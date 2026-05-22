import { Helmet } from "react-helmet-async";

const BASE_URL = "https://parking.slogsolutions.com";
const DEFAULT_IMAGE = `${BASE_URL}/Park_your_Vehicle_log.png`;
const SITE_NAME = "ParkYourVehicles";
const TWITTER_HANDLE = "@ParkYourVehicles";

interface SEOProps {
  title?: string;
  description?: string;
  keywords?: string;
  image?: string;
  imageAlt?: string;
  url?: string;
  type?: "website" | "article" | "place";
  noIndex?: boolean;
}

function toAbsoluteUrl(value: string) {
  return value.startsWith("http") ? value : `${BASE_URL}${value}`;
}

export default function SEO({
  title = "ParkYourVehicles - Find & Book Parking Near You",
  description = "Discover and book parking spaces near you instantly with ParkYourVehicles. Secure, affordable, and hassle-free vehicle parking reservations across India.",
  keywords = "parking, book parking, parking near me, vehicle parking, car parking, bike parking, online parking booking, secure parking India",
  image = DEFAULT_IMAGE,
  imageAlt = "ParkYourVehicles parking booking platform",
  url = BASE_URL,
  type = "website",
  noIndex = false,
}: SEOProps) {
  const fullTitle = title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`;
  const canonicalUrl = toAbsoluteUrl(url);
  const imageUrl = toAbsoluteUrl(image);
  const robots = noIndex ? "noindex,nofollow,noarchive" : "index,follow,max-image-preview:large";
  const openGraphType = type === "article" ? "article" : "website";

  return (
    <Helmet prioritizeSeoTags>
      <html lang="en" />
      <title>{fullTitle}</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="description" content={description} />
      <meta name="keywords" content={keywords} />
      <meta name="author" content={SITE_NAME} />
      <meta name="theme-color" content="#d9342b" />
      <meta name="robots" content={robots} />
      <meta name="googlebot" content={robots} />
      <link rel="canonical" href={canonicalUrl} />

      <meta property="og:locale" content="en_IN" />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:type" content={openGraphType} />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={imageUrl} />
      <meta property="og:image:secure_url" content={imageUrl} />
      <meta property="og:image:alt" content={imageAlt} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:site" content={TWITTER_HANDLE} />
      <meta name="twitter:creator" content={TWITTER_HANDLE} />
      <meta name="twitter:url" content={canonicalUrl} />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={imageUrl} />
      <meta name="twitter:image:alt" content={imageAlt} />
    </Helmet>
  );
}
