import { Inter, Poppins, Montserrat, Playfair_Display, Cairo, Tajawal } from "next/font/google";

// All allowlisted fonts are declared here (next/font must be static). They are self-hosted by Next
// and only downloaded by the browser when the page actually uses them.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-poppins", display: "swap" });
const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-montserrat", display: "swap" });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair-display", display: "swap" });
const cairo = Cairo({ subsets: ["arabic", "latin"], variable: "--font-cairo", display: "swap" });
const tajawal = Tajawal({ subsets: ["arabic", "latin"], weight: ["400", "500", "700"], variable: "--font-tajawal", display: "swap" });

export const fontVariables = [inter, poppins, montserrat, playfair, cairo, tajawal]
  .map((f) => f.variable)
  .join(" ");
