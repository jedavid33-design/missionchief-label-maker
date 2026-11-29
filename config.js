/* MissionChief Label Maker — central configuration.
   All rendering specs live here. Colors, font size and padding were measured
   from Julie's existing label set (Nov 27, 2026) and approved by her:
   12px font, Patrol stays blue/white. */
const CONFIG = {
  label: {
    height: 18,        // px, fixed — every label is exactly this tall
    fontPx: 12,        // px, fixed — lettering never shrinks to fit
    padX: 6,           // px of background on each side of the lettering
    baselineY: 14,     // shared baseline so every label sits identically
    fontFamily: "LabelSans",
    fontWeight: "700",
  },
  departments: {
    fire: {
      name: "Fire",
      bg: "#C62828", fg: "#FFFFFF",
      vehicles: ["Engine", "Ladder", "Rescue", "Utility", "Battalion", "Air", "Hazmat", "Tanker", "Brush"],
    },
    ems: {
      name: "EMS",
      bg: "#16856B", fg: "#FFFFFF",
      vehicles: ["RA", "EMS Supervisor"],
    },
    police: {
      name: "Police",
      bg: "#2462AB", fg: "#FFFFFF",
      vehicles: ["Patrol", "K-9", "SWAT", "Transport", "Supervisor"],
    },
  },
  icon: {
    size: 18,          // px, square
    fontPx: 13,
    borderWidth: 1.5,  // for "border" style icons (halved Nov 28, 2026 at Julie's request)
    inset: 2,          // white inset square for "filled" style icons
    fontFamily: "LabelSans",
    fontWeight: "700",
  },
  buildings: {
    fireStation:   { name: "Fire Station",    letter: "F", style: "border", color: "#C62828" },
    emsStation:    { name: "EMS Station",     letter: "E", style: "border", color: "#16856B" },
    policeStation: { name: "Police Station",  letter: "P", style: "border", color: "#2462AB" },
    hospital:      { name: "Hospital",        letter: "H", style: "filled", color: "#008036" },
    jail:          { name: "Jail / Prison",   letter: "J", style: "filled", color: "#336FB5" },
    dispatch:      { name: "Dispatch Center", letter: "D", style: "border", color: "#455A64" },
  },
};
