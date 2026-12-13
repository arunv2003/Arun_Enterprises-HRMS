import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  compress: true,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
    ],
  },
  experimental: {
    optimizePackageImports: [
      '@mui/material',
      '@mui/icons-material',
      'lucide-react',
      'recharts',
    ],
    serverActions: {
      bodySizeLimit: '5mb',
    },
  },
};

export default nextConfig;
