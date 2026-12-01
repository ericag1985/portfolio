export type Role = {
  title: string;
  start: string;
  end: string;
  bullets: string[];
};

export type Employer = {
  name: string;
  location: string;
  dates: string;
  summary?: string;
  roles: Role[];
};

export type Certification = {
  name: string;
  issuer: string;
  year: string;
};

export type SectionId = 'about' | 'experience' | 'work-demos';

export type LabLink = { label: string; path: string };

/** A card linking to one example PR of the accessibility checker. */
export type DemoLink = { title: string; description: string; href: string };

export type LabCard = {
  title: string;
  description: string;
  path: string;
  more?: LabLink[];
};
