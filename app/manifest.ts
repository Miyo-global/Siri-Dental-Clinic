import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Siri Dental", short_name: "Siri Dental", description: "Calm dental care across Andhra Pradesh and Telangana.",
    start_url: "/", display: "standalone", background_color: "#EEF4F2", theme_color: "#0E3B3A",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
