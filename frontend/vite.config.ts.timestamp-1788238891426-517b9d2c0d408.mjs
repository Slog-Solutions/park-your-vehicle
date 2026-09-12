// vite.config.ts
import { defineConfig } from "file:///C:/Users/hanuk/park-your-vehicle/frontend/node_modules/vite/dist/node/index.js";
import react from "file:///C:/Users/hanuk/park-your-vehicle/frontend/node_modules/@vitejs/plugin-react/dist/index.js";
import { ViteImageOptimizer } from "file:///C:/Users/hanuk/park-your-vehicle/frontend/node_modules/vite-plugin-image-optimizer/dist/index.js";
var vite_config_default = defineConfig({
  plugins: [
    react(),
    ViteImageOptimizer({
      jpg: { quality: 80 },
      jpeg: { quality: 80 },
      png: { quality: 85, compressionLevel: 8 },
      webp: { quality: 80 }
    })
  ],
  optimizeDeps: {
    exclude: ["lucide-react"]
  },
  server: {
    proxy: {
      "/api": {
        target: "https://parkfinder-47kp.onrender.com",
        changeOrigin: true
      }
    }
  },
  define: {
    "process.env.GOOGLE_CLIENT_ID": JSON.stringify(process.env.GOOGLE_CLIENT_ID),
    "process.env.MAPBOX_TOKEN": JSON.stringify(process.env.MAPBOX_TOKEN)
  }
});
export {
  vite_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsidml0ZS5jb25maWcudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImNvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9kaXJuYW1lID0gXCJDOlxcXFxVc2Vyc1xcXFxoYW51a1xcXFxwYXJrLXlvdXItdmVoaWNsZVxcXFxmcm9udGVuZFwiO2NvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9maWxlbmFtZSA9IFwiQzpcXFxcVXNlcnNcXFxcaGFudWtcXFxccGFyay15b3VyLXZlaGljbGVcXFxcZnJvbnRlbmRcXFxcdml0ZS5jb25maWcudHNcIjtjb25zdCBfX3ZpdGVfaW5qZWN0ZWRfb3JpZ2luYWxfaW1wb3J0X21ldGFfdXJsID0gXCJmaWxlOi8vL0M6L1VzZXJzL2hhbnVrL3BhcmsteW91ci12ZWhpY2xlL2Zyb250ZW5kL3ZpdGUuY29uZmlnLnRzXCI7aW1wb3J0IHsgZGVmaW5lQ29uZmlnIH0gZnJvbSAndml0ZSc7XHJcbmltcG9ydCByZWFjdCBmcm9tICdAdml0ZWpzL3BsdWdpbi1yZWFjdCc7XHJcbmltcG9ydCB7IFZpdGVJbWFnZU9wdGltaXplciB9IGZyb20gJ3ZpdGUtcGx1Z2luLWltYWdlLW9wdGltaXplcic7XHJcblxyXG5leHBvcnQgZGVmYXVsdCBkZWZpbmVDb25maWcoe1xyXG4gIHBsdWdpbnM6IFtcclxuICAgIHJlYWN0KCksXHJcbiAgICBWaXRlSW1hZ2VPcHRpbWl6ZXIoe1xyXG4gICAgICBqcGc6IHsgcXVhbGl0eTogODAgfSxcclxuICAgICAganBlZzogeyBxdWFsaXR5OiA4MCB9LFxyXG4gICAgICBwbmc6IHsgcXVhbGl0eTogODUsIGNvbXByZXNzaW9uTGV2ZWw6IDggfSxcclxuICAgICAgd2VicDogeyBxdWFsaXR5OiA4MCB9LFxyXG4gICAgfSksXHJcbiAgXSxcclxuICBvcHRpbWl6ZURlcHM6IHtcclxuICAgIGV4Y2x1ZGU6IFsnbHVjaWRlLXJlYWN0J10sXHJcbiAgfSxcclxuICBzZXJ2ZXI6IHtcclxuICAgIHByb3h5OiB7XHJcbiAgICAgICcvYXBpJzoge1xyXG4gICAgICAgIHRhcmdldDogJ2h0dHBzOi8vcGFya2ZpbmRlci00N2twLm9ucmVuZGVyLmNvbScsXHJcbiAgICAgICAgY2hhbmdlT3JpZ2luOiB0cnVlLFxyXG4gICAgICB9LFxyXG4gICAgfSxcclxuICB9LFxyXG4gIGRlZmluZToge1xyXG4gICAgJ3Byb2Nlc3MuZW52LkdPT0dMRV9DTElFTlRfSUQnOiBKU09OLnN0cmluZ2lmeShwcm9jZXNzLmVudi5HT09HTEVfQ0xJRU5UX0lEKSxcclxuICAgICdwcm9jZXNzLmVudi5NQVBCT1hfVE9LRU4nOiBKU09OLnN0cmluZ2lmeShwcm9jZXNzLmVudi5NQVBCT1hfVE9LRU4pLFxyXG4gIH0sXHJcbn0pO1xyXG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQXVULFNBQVMsb0JBQW9CO0FBQ3BWLE9BQU8sV0FBVztBQUNsQixTQUFTLDBCQUEwQjtBQUVuQyxJQUFPLHNCQUFRLGFBQWE7QUFBQSxFQUMxQixTQUFTO0FBQUEsSUFDUCxNQUFNO0FBQUEsSUFDTixtQkFBbUI7QUFBQSxNQUNqQixLQUFLLEVBQUUsU0FBUyxHQUFHO0FBQUEsTUFDbkIsTUFBTSxFQUFFLFNBQVMsR0FBRztBQUFBLE1BQ3BCLEtBQUssRUFBRSxTQUFTLElBQUksa0JBQWtCLEVBQUU7QUFBQSxNQUN4QyxNQUFNLEVBQUUsU0FBUyxHQUFHO0FBQUEsSUFDdEIsQ0FBQztBQUFBLEVBQ0g7QUFBQSxFQUNBLGNBQWM7QUFBQSxJQUNaLFNBQVMsQ0FBQyxjQUFjO0FBQUEsRUFDMUI7QUFBQSxFQUNBLFFBQVE7QUFBQSxJQUNOLE9BQU87QUFBQSxNQUNMLFFBQVE7QUFBQSxRQUNOLFFBQVE7QUFBQSxRQUNSLGNBQWM7QUFBQSxNQUNoQjtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQUEsRUFDQSxRQUFRO0FBQUEsSUFDTixnQ0FBZ0MsS0FBSyxVQUFVLFFBQVEsSUFBSSxnQkFBZ0I7QUFBQSxJQUMzRSw0QkFBNEIsS0FBSyxVQUFVLFFBQVEsSUFBSSxZQUFZO0FBQUEsRUFDckU7QUFDRixDQUFDOyIsCiAgIm5hbWVzIjogW10KfQo=
