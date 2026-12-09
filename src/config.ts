import configData from '../config.json';

export interface NavLink {
  label: string;
  url: string;
}

export interface IconLink {
  label: string;
  icon: string;
  url: string;
}

/** Community platform entries use `name` instead of `label` */
export interface CommunityLink {
  name: string;
  icon: string;
  url: string;
}

export interface Testimonial {
  name: string;
  role: string;
  /** Optional avatar image URL; falls back to `initial` */
  avatar?: string;
  /** Fallback letter shown when no avatar is available */
  initial?: string;
  rating: number;
  quote: string;
}

export interface TechStackItem {
  name: string;
  icon: string;
}

export interface SiteConfig {
  title: string;
  description: string;
  thumbnail: string;
  url: string;
  language: string;
  author: string;
  keywords: string[];
  theme: string;
  hero: {
    badge: string;
    title: string;
    titleAccent: string;
  };
  navbar: {
    logo: string;
    links: NavLink[];
  };
  footer: {
    copyright: string;
    menu: NavLink[];
    legal: NavLink[];
  };
  social: IconLink[];
  community: CommunityLink[];
  testimonials: Testimonial[];
  organization: {
    /** GitHub usernames; avatars are derived from the username */
    team: string[];
    techStack: TechStackItem[];
  };
}

export const config: SiteConfig = configData;
