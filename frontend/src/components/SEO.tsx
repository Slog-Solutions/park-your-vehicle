// import { Helmet } from 'react-helmet-async';

// const BASE_URL = 'https://parking.slogsolutions.com';
// const DEFAULT_IMAGE = `${BASE_URL}/Park_your_Vehicle_log.png`;
// const SITE_NAME = 'ParkYourVehicles';

// interface SEOProps {
//   title?: string;
//   description?: string;
//   keywords?: string;
//   image?: string;
//   url?: string;
//   type?: 'website' | 'article' | 'place';
//   noIndex?: boolean;
// }

// export default function SEO({
//   title = 'ParkYourVehicles – Find & Book Parking Near You',
//   description = 'Discover and book parking spaces near you instantly with ParkYourVehicles. Secure, affordable and hassle-free vehicle parking reservations across India.',
//   keywords = 'parking, book parking, find parking near me, parking space, vehicle parking, car parking, two wheeler parking, parking reservation, online parking',
//   image = DEFAULT_IMAGE,
//   url = BASE_URL,
//   type = 'website',
//   noIndex = false,
// }: SEOProps) {
//   const fullTitle = title.includes('ParkYourVehicles')
//     ? title
//     : `${title} | ParkYourVehicles`;

//   const canonicalUrl = url.startsWith('http') ? url : `${BASE_URL}${url}`;

//   return (
//     <Helmet>
//       {/* Primary meta */}
//       <title>{fullTitle}</title>
//       <meta name="description" content={description} />
//       <meta name="keywords" content={keywords} />
//       <meta name="author" content="ParkYourVehicles" />
//       <meta name="robots" content={noIndex ? 'noindex,nofollow' : 'index,follow'} />
//       <link rel="canonical" href={canonicalUrl} />

//       {/* Open Graph */}
//       <meta property="og:type" content={type} />
//       <meta property="og:url" content={canonicalUrl} />
//       <meta property="og:title" content={fullTitle} />
//       <meta property="og:description" content={description} />
//       <meta property="og:image" content={image} />
//       <meta property="og:image:width" content="1200" />
//       <meta property="og:image:height" content="630" />
//       <meta property="og:site_name" content={SITE_NAME} />
//       <meta property="og:locale" content="en_IN" />

//       {/* Twitter Card */}
//       <meta name="twitter:card" content="summary_large_image" />
//       <meta name="twitter:site" content="@ParkYourVehicles" />
//       <meta name="twitter:url" content={canonicalUrl} />
//       <meta name="twitter:title" content={fullTitle} />
//       <meta name="twitter:description" content={description} />
//       <meta name="twitter:image" content={image} />

//       {/* Mobile / viewport */}
//       <meta name="theme-color" content="#FFC107" />
//     </Helmet>
//   );
// }


import { Helmet } from "react-helmet-async";

const BASE_URL = "https://parking.slogsolutions.com";
const DEFAULT_IMAGE = `${BASE_URL}/Park_your_Vehicle_log.png`;
const SITE_NAME = "ParkYourVehicles";

interface SEOProps {
  title?: string;
  description?: string;
  keywords?: string;
  image?: string;
  url?: string;
  type?: "website" | "article" | "place";
  noIndex?: boolean;
}

export default function SEO({
  title = "ParkYourVehicles – Find & Book Parking Near You",
  description = "Discover and book parking spaces near you instantly with ParkYourVehicles. Secure, affordable and hassle-free vehicle parking reservations across India.",
  keywords = "parking, book parking, parking near me, vehicle parking, car parking, bike parking, online parking booking, secure parking India",
  image = DEFAULT_IMAGE,
  url = BASE_URL,
  type = "website",
  noIndex = false,
}: SEOProps) {
  const fullTitle = title.includes("ParkYourVehicles")
    ? title
    : `${title} | ParkYourVehicles`;

  const canonicalUrl = url.startsWith("http")
    ? url
    : `${BASE_URL}${url}`;

  const imageUrl = image.startsWith("http")
    ? image
    : `${BASE_URL}${image}`;

  return (
    <Helmet>
      {/* Basic SEO */}
      <html lang="en" />

      <title>{fullTitle}</title>

      <meta name="viewport" content="width=device-width, initial-scale=1" />

      <meta name="description" content={description} />

      <meta name="keywords" content={keywords} />

      <meta name="author" content="ParkYourVehicles" />

      <meta
        name="robots"
        content={noIndex ? "noindex,nofollow" : "index,follow"}
      />

      <meta name="theme-color" content="#FFC107" />

      <link rel="canonical" href={canonicalUrl} />

      {/* Favicons */}
      <link rel="icon" href="/favicon.ico" />

      <link rel="apple-touch-icon" href="/apple-touch-icon.png" />

      {/* Open Graph */}
      <meta property="og:type" content={type} />

      <meta property="og:url" content={canonicalUrl} />

      <meta property="og:title" content={fullTitle} />

      <meta property="og:description" content={description} />

      <meta property="og:image" content={imageUrl} />

      <meta property="og:image:secure_url" content={imageUrl} />

      <meta property="og:image:width" content="1200" />

      <meta property="og:image:height" content="630" />

      <meta property="og:site_name" content={SITE_NAME} />

      <meta property="og:locale" content="en_IN" />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />

      <meta name="twitter:site" content="@ParkYourVehicles" />

      <meta name="twitter:creator" content="@ParkYourVehicles" />

      <meta name="twitter:url" content={canonicalUrl} />

      <meta name="twitter:title" content={fullTitle} />

      <meta name="twitter:description" content={description} />

      <meta name="twitter:image" content={imageUrl} />
    </Helmet>
  );
}