// Input limits. Long enough for any real name, short enough that the page layout holds them
// (long values shrink to a floor, then wrap). Typing past a limit just stops.
export const LIMITS = {
  name: 80, // student, parent and course names
  school: 80,
  title: 60, // parent title
  college: 80,
  address: 160,
  email: 120,
  phone: 32,
} as const;
