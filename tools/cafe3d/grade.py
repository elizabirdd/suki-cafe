"""The café's colour mood, applied when packing. Lower WARM for cooler wood, or set all three to 1 for the raw render."""
import numpy as np
from PIL import Image
WHITE = (.945, 1.0, 1.08)   # red, green, blue: pulls the cream walls and sunlight to neutral
WARM = .40                   # how much of the orange and yellow stays
GREEN = .80                  # how much of the plants' green stays

def grade(im, pet=False):
    """The pet keeps nearly all of its own colour, so it still looks like itself."""
    a = np.asarray(im.convert('RGBA'), np.float32); c = a[..., :3] / 255
    k = .35 if pet else 1
    c = c * (1 + (np.array(WHITE, np.float32) - 1) * k)
    l = (c @ np.array([.3, .59, .11], np.float32))[..., None]; r, g, b = c[..., 0], c[..., 1], c[..., 2]
    warm = np.clip((r - b) * 6, 0, 1) * np.clip((r - g) * 30 + .6, 0, 1); green = np.clip((g - r) * 12, 0, 1) * np.clip((g - b) * 8, 0, 1)
    # painted accents such as the red tag and book keep more colour than wood does
    vivid = np.clip(((r - g) - .32) * 6, 0, 1); keep = 1 - warm * (1 - WARM) * (1 - .6 * vivid) - green * (1 - GREEN)
    # white things in shade would turn lilac, so pale blues go most of the way to grey
    keep = keep - .7 * np.clip((b - r) * 20, 0, 1) * np.clip(1 - (b - r) * 5, 0, 1)
    keep = 1 - (1 - keep) * (.25 if pet else 1)
    c = l + (c - l) * keep[..., None]
    return Image.fromarray(np.dstack([np.clip(c, 0, 1) * 255, a[..., 3]]).round().astype('uint8'), 'RGBA')
