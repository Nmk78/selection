// The candidate page's two looks: blue for King & Prince, teal for Queen &
// Princess. Every class is written out in full so Tailwind finds it.
export type Gender = "male" | "female";

export type CandidateTheme = {
  frame: string;
  frameShadow: string;
  badge: string;
  name: string;
  soft: string;
  chip: string;
  chipLabel: string;
  heading: string;
  hobby: string;
  button: string;
  thumbRing: string;
  card: string;
  reactionOn: string;
  reactionOff: string;
  preset: string;
  divider: string;
  closedButton: string;
  note: string;
  noteIcon: string;
  focus: string;
};

export const candidateTheme: Record<Gender, CandidateTheme> = {
  male: {
    frame: "from-candidate-male-300 via-candidate-male-500 to-candidate-male-800",
    frameShadow: "shadow-candidate-male-600/25",
    badge: "from-candidate-male-500 to-candidate-male-700 shadow-candidate-male-700/30",
    name: "from-candidate-male-800 via-candidate-male-700 to-candidate-male-500",
    soft: "border border-candidate-male-200 bg-white/80 text-candidate-male-800 shadow-sm",
    chip: "border-candidate-male-100 bg-white/80",
    chipLabel: "text-candidate-male-600",
    heading: "text-candidate-male-700",
    hobby: "border-candidate-male-200 bg-candidate-male-50 text-candidate-male-800",
    button:
      "bg-gradient-to-r from-candidate-male-500 via-candidate-male-600 to-candidate-male-700 shadow-candidate-male-600/30 hover:from-candidate-male-600 hover:via-candidate-male-700 hover:to-candidate-male-800",
    thumbRing: "ring-candidate-male-500",
    card: "border-candidate-male-100 from-candidate-male-50/90 to-white/80",
    reactionOn: "border-candidate-male-500 bg-candidate-male-50 text-candidate-male-800",
    reactionOff: "border-candidate-male-100 bg-white hover:border-candidate-male-300",
    preset: "border-candidate-male-100 bg-white text-gray-800",
    divider: "border-candidate-male-100",
    closedButton: "border-candidate-male-300 bg-candidate-male-50 text-candidate-male-700/75",
    note: "border-candidate-male-200 bg-candidate-male-50 text-candidate-male-900",
    noteIcon: "bg-candidate-male-100 text-candidate-male-700",
    focus: "focus-visible:ring-candidate-male-500",
  },
  female: {
    frame: "from-candidate-female-300 via-candidate-female-500 to-candidate-female-800",
    frameShadow: "shadow-candidate-female-600/25",
    badge: "from-candidate-female-500 to-candidate-female-700 shadow-candidate-female-700/30",
    name: "from-candidate-female-800 via-candidate-female-700 to-candidate-female-500",
    soft: "border border-candidate-female-200 bg-white/80 text-candidate-female-800 shadow-sm",
    chip: "border-candidate-female-100 bg-white/80",
    chipLabel: "text-candidate-female-700",
    heading: "text-candidate-female-700",
    hobby: "border-candidate-female-200 bg-candidate-female-50 text-candidate-female-800",
    button:
      "bg-gradient-to-r from-candidate-female-500 via-candidate-female-600 to-candidate-female-700 shadow-candidate-female-600/30 hover:from-candidate-female-600 hover:via-candidate-female-700 hover:to-candidate-female-800",
    thumbRing: "ring-candidate-female-500",
    card: "border-candidate-female-100 from-candidate-female-50/90 to-white/80",
    reactionOn: "border-candidate-female-500 bg-candidate-female-50 text-candidate-female-800",
    reactionOff: "border-candidate-female-100 bg-white hover:border-candidate-female-300",
    preset: "border-candidate-female-100 bg-white text-gray-800",
    divider: "border-candidate-female-100",
    closedButton: "border-candidate-female-300 bg-candidate-female-50 text-candidate-female-800/75",
    note: "border-candidate-female-200 bg-candidate-female-50 text-candidate-female-900",
    noteIcon: "bg-candidate-female-100 text-candidate-female-700",
    focus: "focus-visible:ring-candidate-female-500",
  },
};
