import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import SEO from '../../components/SEO';
import { BreadcrumbSchema } from '../../components/SchemaMarkup';
import BlogCard from '../../components/blog/BlogCard';
import { blogs, getLocalizedBlog } from '../../data/blogs';
import { Link } from 'react-router-dom';
import vehiclesParkedImg from '../../assest/vehicles-parked.png';

const BASE_URL = 'https://parking.slogsolutions.com';

const categories = ['All', ...Array.from(new Set(blogs.map((b) => b.category)))];

export default function BlogList() {
  const { t, i18n } = useTranslation();
  const [selectedCategory, setSelectedCategory] = useState('All');

  const sortedBlogs = useMemo(() => {
    return [...blogs].sort(
      (a, b) => new Date(b.publishDate).getTime() - new Date(a.publishDate).getTime(),
    );
  }, []);

  const filteredBlogs = useMemo(() => {
    if (selectedCategory === 'All') return sortedBlogs;
    return sortedBlogs.filter((b) => b.category === selectedCategory);
  }, [selectedCategory, sortedBlogs]);

  const featuredBlog = filteredBlogs[0];
  const otherBlogs = filteredBlogs.slice(1);

  return (
    <>
      <SEO
        title="Parking Tips, City Guides and Booking Help - ParkYourVehicles Blog"
        description="Read expert parking guides, city-wise parking tips, and smart booking advice from ParkYourVehicles. Find the best parking in Dehradun, Delhi, Noida, and more."
        keywords="parking blog India, parking tips, Dehradun parking guide, Delhi parking, how to book parking, monthly parking, parking in India"
        url={`${BASE_URL}/blogs`}
        type="website"
      />
      <BreadcrumbSchema
        items={[
          { name: t('blogPage.home', 'Home'), url: `${BASE_URL}/` },
          { name: t('blogPage.blog', 'Blog'), url: `${BASE_URL}/blogs` },
        ]}
      />

      <section className="relative overflow-hidden px-4 py-16 text-white sm:px-6 lg:px-10 min-h-[320px] flex items-center">
        {/* Full-bleed background */}
        <div className="absolute inset-0 pointer-events-none select-none">
          <img
            src={vehiclesParkedImg}
            alt="Vehicles parked in a modern facility"
            className="h-full w-full object-cover object-center"
          />
          {/* Heavy dark overlay so text remains crisp */}
          <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/75 to-black/55" />
          {/* Bottom vignette to blend into next section */}
          <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 to-transparent" />
        </div>

        {/* Content */}
        <div className="relative z-10 mx-auto max-w-[1220px] w-full">
          {/* Label */}
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-[#ff3232]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#ff3232] inline-block" />
            {t('blogPage.badge', 'ParkYourVehicles Blog')}
          </p>

          {/* Headline — mixed white + red */}
          <h1 className="mt-4 text-[clamp(2rem,5vw,3.75rem)] font-black leading-[1.1] tracking-tight">
            <span className="text-white">{t('blogPage.heroFind', 'Find ')}</span>
            <span className="text-[#ff3232]">{t('blogPage.heroYourSpot', 'your spot.')}</span>
            <br />
            <span className="text-white">{t('blogPage.heroOwn', 'Own ')}</span>
            <span className="text-[#ff3232]">{t('blogPage.heroTheJourney', 'the journey.')}</span>
          </h1>

          {/* Description */}
          <p className="mt-5 max-w-md text-sm leading-6 text-white/65 sm:text-base sm:leading-7">
            {t('blogPage.subtitle', 'Real parking guides. Local city tips. Smarter booking advice. All in one place.')}
          </p>

          {/* Pills with colored dots */}
          <div className="mt-7 flex flex-wrap gap-3 text-xs font-bold uppercase tracking-[0.12em]">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-4 py-2 text-white/80 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-green-400 shrink-0" />
              {t('blogPage.latestGuides', 'Latest Guides')}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-4 py-2 text-white/80 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-amber-400 shrink-0" />
              {t('blogPage.cityParking', 'City Parking')}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-4 py-2 text-white/80 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-rose-400 shrink-0" />
              {t('blogPage.smartBookings', 'Smart Bookings')}
            </span>
          </div>
        </div>
      </section>

      {/* Interactive Category Filter Pills */}
      <section className="sticky top-0 z-10 border-b border-black/8 bg-white/90 px-4 py-3 backdrop-blur sm:px-6 lg:px-10 dark:border-white/10 dark:bg-neutral-900/90">
        <div className="mx-auto flex max-w-[1220px] gap-2 overflow-x-auto pb-1 no-scrollbar">
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  isSelected
                    ? 'border-[#d9342b] bg-[#d9342b] text-white shadow-sm'
                    : 'border-black/10 bg-[#f5f3ee] text-black/70 hover:border-[#d9342b] hover:text-[#d9342b] dark:border-white/10 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:border-[#ff4d4d] dark:hover:text-[#ff4d4d]'
                }`}
              >
                {t(`blogPage.categories.${cat}`, cat)}
              </button>
            );
          })}
        </div>
      </section>

      <main className="px-4 py-14 sm:px-6 lg:px-10 dark:bg-neutral-950">
        <div className="mx-auto max-w-[1220px] space-y-10">
          {featuredBlog && (() => {
            const locFeatured = getLocalizedBlog(featuredBlog, i18n.language);
            return (
              <Link
                to={`/blog/${locFeatured.slug}`}
                className="group grid overflow-hidden rounded-[32px] bg-[#171717] text-white shadow-[0_30px_90px_rgba(23,23,23,0.18)] lg:grid-cols-[1.1fr_0.9fr] dark:ring-1 dark:ring-white/10"
              >
                <div className="relative min-h-[320px] overflow-hidden">
                  <img
                    src={locFeatured.featuredImage}
                    alt={locFeatured.title}
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-tr from-black/65 via-black/20 to-transparent" />
                </div>
                <div className="flex flex-col justify-between p-8 sm:p-10">
                  <div>
                    <span className="inline-flex rounded-full bg-[#d9342b] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-white">
                      {t('blogPage.featuredGuide', 'Featured guide')}
                    </span>
                    <h2 className="mt-5 text-[clamp(1.8rem,4vw,3.2rem)] font-semibold leading-tight">
                      {locFeatured.title}
                    </h2>
                    <p className="mt-5 text-base leading-8 text-white/68">
                      {locFeatured.description}
                    </p>
                    <div className="mt-6 space-y-2">
                      {locFeatured.summaryPoints.map((point) => (
                        <div key={point} className="flex items-start gap-3 text-sm text-white/78">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#ff3232]" />
                          <span>{point}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-8 flex flex-wrap items-center gap-4 text-xs font-semibold uppercase tracking-[0.12em] text-white/60">
                    <span>
                      {new Date(locFeatured.publishDate).toLocaleDateString(
                        i18n.language === 'hi' ? 'hi-IN' : 'en-IN',
                        { day: 'numeric', month: 'long', year: 'numeric' }
                      )}
                    </span>
                    <span>{locFeatured.readTime}</span>
                    <span>{t('blogPage.updatedYear', 'Updated 2026')}</span>
                  </div>
                </div>
              </Link>
            );
          })()}

          {otherBlogs.length > 0 && (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {otherBlogs.map((blog) => (
                <BlogCard key={blog.slug} blog={blog} />
              ))}
            </div>
          )}
        </div>
      </main>

      <section className="border-t border-black/8 bg-[#f5f3ee] px-4 py-12 sm:px-6 lg:px-10 dark:border-white/10 dark:bg-neutral-900">
        <div className="mx-auto max-w-[1220px]">
          <p className="mb-6 text-xs font-bold uppercase tracking-[0.2em] text-black/40 dark:text-neutral-400">
            {t('blogPage.parkingByCity', 'Parking by city')}
          </p>
          <div className="flex flex-wrap gap-3">
            {[
              { key: 'dehradun', href: '/parking-in-dehradun', fallback: 'Parking in Dehradun' },
              { key: 'monthlyDehradun', href: '/monthly-parking-dehradun', fallback: 'Monthly Parking Dehradun' },
              { key: 'delhi', href: '/parking-in-delhi', fallback: 'Parking in Delhi' },
              { key: 'noida', href: '/parking-in-noida', fallback: 'Parking in Noida' },
              { key: 'igiAirport', href: '/parking-near-igi-airport', fallback: 'Parking Near IGI Airport' },
            ].map(({ key, href, fallback }) => (
              <Link
                key={href}
                to={href}
                className="rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-black/70 shadow-sm ring-1 ring-black/8 transition hover:text-[#d9342b] dark:bg-neutral-800 dark:text-neutral-200 dark:ring-white/10 dark:hover:text-[#ff4d4d]"
              >
                {t(`blogPage.cityLinks.${key}`, fallback)}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
