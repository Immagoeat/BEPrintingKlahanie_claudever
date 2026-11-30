// Searchable list of common 3D printers, used by the "find your printer" search.
// Add new models anytime: [brand, model, type]. Type is "FDM" or "Resin".
const PRINTER_CATALOG = [
  // Bambu Lab
  ["Bambu Lab", "A1 mini", "FDM"], ["Bambu Lab", "A1", "FDM"], ["Bambu Lab", "P1P", "FDM"], ["Bambu Lab", "P1S", "FDM"],
  ["Bambu Lab", "P2S", "FDM"], ["Bambu Lab", "X1 Carbon", "FDM"], ["Bambu Lab", "X1E", "FDM"], ["Bambu Lab", "H2D", "FDM"], ["Bambu Lab", "H2S", "FDM"],
  // Prusa
  ["Prusa", "MINI+", "FDM"], ["Prusa", "MK3S+", "FDM"], ["Prusa", "MK4", "FDM"], ["Prusa", "MK4S", "FDM"], ["Prusa", "Core One", "FDM"],
  ["Prusa", "XL", "FDM"], ["Prusa", "SL1S Speed", "Resin"],
  // Creality
  ["Creality", "Ender 3", "FDM"], ["Creality", "Ender 3 Pro", "FDM"], ["Creality", "Ender 3 V2", "FDM"], ["Creality", "Ender 3 V2 Neo", "FDM"],
  ["Creality", "Ender 3 S1", "FDM"], ["Creality", "Ender 3 S1 Pro", "FDM"], ["Creality", "Ender 3 V3", "FDM"], ["Creality", "Ender 3 V3 SE", "FDM"],
  ["Creality", "Ender 3 V3 KE", "FDM"], ["Creality", "Ender 3 V3 Plus", "FDM"], ["Creality", "Ender 5 Pro", "FDM"], ["Creality", "Ender 5 S1", "FDM"],
  ["Creality", "Ender 5 Plus", "FDM"], ["Creality", "CR-10", "FDM"], ["Creality", "CR-10 V3", "FDM"], ["Creality", "CR-10 SE", "FDM"],
  ["Creality", "CR-10 Smart Pro", "FDM"], ["Creality", "K1", "FDM"], ["Creality", "K1C", "FDM"], ["Creality", "K1 Max", "FDM"],
  ["Creality", "K2 Plus", "FDM"], ["Creality", "K2 Pro", "FDM"], ["Creality", "Hi", "FDM"], ["Creality", "Halot-One", "Resin"],
  ["Creality", "Halot-Mage", "Resin"], ["Creality", "Halot-Mage S", "Resin"],
  // Anycubic
  ["Anycubic", "Kobra 2", "FDM"], ["Anycubic", "Kobra 2 Neo", "FDM"], ["Anycubic", "Kobra 2 Pro", "FDM"], ["Anycubic", "Kobra 2 Plus", "FDM"],
  ["Anycubic", "Kobra 2 Max", "FDM"], ["Anycubic", "Kobra 3", "FDM"], ["Anycubic", "Kobra 3 Combo", "FDM"], ["Anycubic", "Kobra S1", "FDM"],
  ["Anycubic", "Vyper", "FDM"], ["Anycubic", "i3 Mega", "FDM"], ["Anycubic", "Photon Mono 2", "Resin"], ["Anycubic", "Photon Mono 4", "Resin"],
  ["Anycubic", "Photon Mono M5s", "Resin"], ["Anycubic", "Photon Mono M5s Pro", "Resin"], ["Anycubic", "Photon Mono M7", "Resin"],
  ["Anycubic", "Photon Mono M7 Pro", "Resin"], ["Anycubic", "Photon Mono X 6Ks", "Resin"],
  // Elegoo
  ["Elegoo", "Neptune 3 Pro", "FDM"], ["Elegoo", "Neptune 3 Plus", "FDM"], ["Elegoo", "Neptune 4", "FDM"], ["Elegoo", "Neptune 4 Pro", "FDM"],
  ["Elegoo", "Neptune 4 Plus", "FDM"], ["Elegoo", "Neptune 4 Max", "FDM"], ["Elegoo", "Centauri Carbon", "FDM"], ["Elegoo", "Mars 3", "Resin"],
  ["Elegoo", "Mars 4", "Resin"], ["Elegoo", "Mars 4 Ultra", "Resin"], ["Elegoo", "Mars 5", "Resin"], ["Elegoo", "Mars 5 Ultra", "Resin"],
  ["Elegoo", "Saturn 2", "Resin"], ["Elegoo", "Saturn 3", "Resin"], ["Elegoo", "Saturn 3 Ultra", "Resin"], ["Elegoo", "Saturn 4", "Resin"],
  ["Elegoo", "Saturn 4 Ultra", "Resin"], ["Elegoo", "Jupiter", "Resin"],
  // Sovol
  ["Sovol", "SV04", "FDM"], ["Sovol", "SV06", "FDM"], ["Sovol", "SV06 Plus", "FDM"], ["Sovol", "SV06 ACE", "FDM"], ["Sovol", "SV07", "FDM"],
  ["Sovol", "SV07 Plus", "FDM"], ["Sovol", "SV08", "FDM"], ["Sovol", "Zero", "FDM"],
  // Flashforge
  ["Flashforge", "Adventurer 3", "FDM"], ["Flashforge", "Adventurer 4", "FDM"], ["Flashforge", "Adventurer 5M", "FDM"],
  ["Flashforge", "Adventurer 5M Pro", "FDM"], ["Flashforge", "AD5X", "FDM"], ["Flashforge", "Creator Pro 2", "FDM"], ["Flashforge", "Guider 3", "FDM"],
  // Qidi
  ["Qidi", "Q1 Pro", "FDM"], ["Qidi", "Plus4", "FDM"], ["Qidi", "X-Plus 3", "FDM"], ["Qidi", "X-Max 3", "FDM"], ["Qidi", "X-Smart 3", "FDM"],
  // Voron & DIY
  ["Voron", "0.2", "FDM"], ["Voron", "Trident", "FDM"], ["Voron", "2.4", "FDM"], ["Voron", "Switchwire", "FDM"],
  ["RatRig", "V-Core 3", "FDM"], ["RatRig", "V-Core 4", "FDM"],
  // Others
  ["AnkerMake", "M5", "FDM"], ["AnkerMake", "M5C", "FDM"],
  ["Artillery", "Sidewinder X1", "FDM"], ["Artillery", "Sidewinder X2", "FDM"], ["Artillery", "Sidewinder X4 Plus", "FDM"], ["Artillery", "Genius Pro", "FDM"],
  ["Snapmaker", "J1", "FDM"], ["Snapmaker", "Artisan", "FDM"], ["Snapmaker", "A350T", "FDM"], ["Snapmaker", "U1", "FDM"],
  ["Ultimaker", "S3", "FDM"], ["Ultimaker", "S5", "FDM"], ["Ultimaker", "S7", "FDM"], ["Ultimaker", "2+ Connect", "FDM"],
  ["Raise3D", "Pro3", "FDM"], ["Raise3D", "E2", "FDM"],
  ["LulzBot", "TAZ 6", "FDM"], ["LulzBot", "TAZ Pro", "FDM"], ["LulzBot", "Mini 2", "FDM"],
  ["Monoprice", "Select Mini V2", "FDM"], ["Monoprice", "Voxel", "FDM"],
  ["Kingroon", "KP3S Pro", "FDM"], ["Kingroon", "KLP1", "FDM"],
  ["Formlabs", "Form 3+", "Resin"], ["Formlabs", "Form 3L", "Resin"], ["Formlabs", "Form 4", "Resin"],
  ["Phrozen", "Sonic Mini 8K S", "Resin"], ["Phrozen", "Sonic Mighty 8K", "Resin"], ["Phrozen", "Sonic Mega 8K", "Resin"],
  ["Uniformation", "GKtwo", "Resin"], ["Uniformation", "GK3 Ultra", "Resin"],
];
