import HeroShowcase from "@/components/home/HeroShowcase";
import CnyShop from "@/components/home/CnyShop";
import Collections from "@/components/home/Collections";
import AboutTeaser from "@/components/home/AboutTeaser";
import InstagramSlider from "@/components/home/InstagramSlider";
import Reviews from "@/components/home/Reviews";
import FeaturedProducts from "@/components/home/FeaturedProducts";

export default function HomePage() {
  return (
    <>
      <HeroShowcase />
      <CnyShop />
      <Collections />
      <FeaturedProducts />
      <AboutTeaser />
      <InstagramSlider />
      <Reviews />
    </>
  );
}
