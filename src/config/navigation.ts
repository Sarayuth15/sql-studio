import {
  BookOpen,
  Boxes,
  Code2,
  Database,
  FileCode2,
  FlaskConical,
  Info,
  LayoutDashboard,
  ScanSearch,
  Settings,
  Sparkles,
  TableProperties,
  Wand2,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
  group: "Workspace" | "Tools" | "Learn" | "App";
}

export const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    description: "Overview, recent activity and quick actions",
    icon: LayoutDashboard,
    group: "Workspace",
  },
  {
    href: "/editor",
    label: "SQL Editor",
    description: "Multi-tab Monaco editor with run, validate and format",
    icon: Code2,
    group: "Workspace",
  },
  {
    href: "/playground",
    label: "Playground",
    description: "Run SQL against an in-browser SQLite sample database",
    icon: FlaskConical,
    group: "Workspace",
  },
  {
    href: "/snippets",
    label: "Snippets",
    description: "Save, tag and organise reusable SQL",
    icon: FileCode2,
    group: "Workspace",
  },
  {
    href: "/formatter",
    label: "Formatter",
    description: "Format or minify SQL with configurable style",
    icon: Wand2,
    group: "Tools",
  },
  {
    href: "/query-builder",
    label: "Query Builder",
    description: "Build SELECT queries visually",
    icon: Boxes,
    group: "Tools",
  },
  {
    href: "/generator",
    label: "SQL Generator",
    description: "Generate DDL, DML and constraint statements",
    icon: Sparkles,
    group: "Tools",
  },
  {
    href: "/schema-designer",
    label: "Schema Designer",
    description: "Design tables and relationships, export DDL",
    icon: TableProperties,
    group: "Tools",
  },
  {
    href: "/analyzer",
    label: "Query Analyzer",
    description: "Find risky patterns and complexity hints",
    icon: ScanSearch,
    group: "Tools",
  },
  {
    href: "/learning",
    label: "Learning Center",
    description: "Beginner-friendly SQL lessons with exercises",
    icon: BookOpen,
    group: "Learn",
  },
  {
    href: "/settings",
    label: "Settings",
    description: "Theme, editor and data management",
    icon: Settings,
    group: "App",
  },
  {
    href: "/about",
    label: "About",
    description: "Project information and limitations",
    icon: Info,
    group: "App",
  },
];

export const APP_NAME = "SQL Studio";
export const APP_VERSION = "1.0.0";
export const APP_ICON = Database;
