import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Siri Dental Hospital", short_name: "Siri Dental", description: "Dentist in Miyapur and Madinaguda, at Allwyn X Roads.",
    start_url: "/", display: "standalone", background_color: "#EEF4F2", theme_color: "#0E3B3A",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
