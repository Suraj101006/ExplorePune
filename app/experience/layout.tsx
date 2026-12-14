import type { Metadata } from 'next';

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://explorepune-guide.vercel.app';

export const metadata: Metadata = {
  title: '3D Pune District Experience & Interactive Taluka Atlas | Explore Pune',
  description:
    'Explore Pune district in interactive 3D Copernicus/SRTM DEM terrain. Discover all 15 talukas, Sahyadri forts, rivers, heritage monuments, and 106 verified destinations.',
  alternates: {
    canonical: '/experience',
  },
  openGraph: {
    title: 'Discover Pune Beyond the Map — 3D District Experience | Explore Pune',
    description:
      'Interactive 3D terrain atlas of Pune district with real taluka boundaries, Sahyadri ridges, destination pins, and heritage storytelling.',
    url: `${baseUrl}/experience`,
    type: 'website',
    images: [
      {
        url: `${baseUrl}/images/pune-map-hero.jpg`,
        width: 1200,
        height: 630,
        alt: '3D Pune District Geographical Atlas on Explore Pune',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: '3D Pune District Experience | Explore Pune',
    description:
      'Explore Pune district talukas, Sahyadri forts, and 106 verified destinations in interactive 3D.',
    images: [`${baseUrl}/images/pune-map-hero.jpg`],
  },
};

export default function ExperienceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
