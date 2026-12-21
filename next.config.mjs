/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  eslint: {
    ignoreDuringBuilds: true,
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: '/api/notebook/:path*',
          destination: '/api/lab-notebook/:path*',
        },
      ],
    };
  },
  async redirects() {
    return [
      {
        source: '/lab-notebook',
        destination: '/notebook',
        permanent: true,
      },
      {
        source: '/lab-notebook/:path*',
        destination: '/notebook/:path*',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
