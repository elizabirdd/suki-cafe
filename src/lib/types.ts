export type Pair = { title: string; url: string };
export type Weight = { label: string; percent: number | null; note?: string };
export type Contact = { name: string; role?: string; email?: string; handle?: string };

export type Module = {
  id: string; code: string; name: string; section: string;
  day: number | null; start: string; end: string; venue: string;
  elearn_url: string;
  has_exam: boolean; exam_at: string | null; exam_venue: string;
  has_presentation: boolean; presentation_at: string | null;
  weights: Weight[]; contacts: Contact[]; links: Pair[];
  topics: Record<string, string>; position: number;
};

export type Task = {
  id: string; module_id: string; week: number; title: string; due_at: string | null;
  place: string; url: string; graded: boolean; weight: number | null; category: string;
  notes: string; done: boolean; routine: boolean;
};

export type CafeEvent = {
  id: string; title: string; at: string; all_day: boolean; kind: 'deadline' | 'event'; place: string; done: boolean;
};

export type Care = { id: string; kind: 'groom' | 'bath'; on_date: string };

export type Jot = { id: string; club_id: string; text: string; due_at: string | null; done: boolean; source: string; created_at: string };

export type Link = { id: string; title: string; url: string; grp: string; position: number };

export type Club = { id: string; name: string; role: string; links: Pair[] };

export type Profile = {
  theme_id: string; custom_theme: unknown | null;
  term_name: string; term_start: string; term_weeks: number; recess_week: number | null;
  pet_name: string; pet_photo: string; pet_coat: string; care_days: number;
  calendar_url: string; learn_url: string; clubs: Club[];
  skip_outside: boolean; onboarded: boolean;
};

export type Tables = {
  modules: Module; tasks: Task; events: CafeEvent; care: Care; jots: Jot; links: Link;
};
export type TableName = keyof Tables;
export type Data = { [K in TableName]: Tables[K][] } & { profile: Profile };

export type CalendarItem = { id: string; title: string; start: string; end: string | null; allDay: boolean; place: string };
