import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: "es2022",
    cssCodeSplit: true,
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "react-vendor",
              test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/,
              priority: 40,
            },
            {
              name: "three",
              test: /node_modules[\\/]three[\\/]/,
              priority: 30,
            },
            {
              name: "leaflet",
              test: /node_modules[\\/](leaflet|react-leaflet|@react-leaflet|topojson-client)[\\/]/,
              priority: 25,
            },
            {
              name: "framer-motion",
              test: /node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
});
