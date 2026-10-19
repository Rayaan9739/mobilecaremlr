import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { getBrandInitials, loadBrands, type BrandViewModel } from "@/services/brandService";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";

export function MobileBrandGrid() {
  const navigate = useNavigate();
  const [brands, setBrands] = useState<BrandViewModel[]>([]);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const refresh = async () => {
      try { setBrands(await loadBrands()); }
      catch (error) { console.error("Failed to load brands:", error); setBrands([]); }
    };
    refresh();
    window.addEventListener("mc_brand_update", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("mc_brand_update", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const visibleBrands = useMemo(() => brands.filter((b) => b.name || b.slug), [brands]);
  // Show 6 initially (2 rows of 3)
  const shownBrands = showAll ? visibleBrands : visibleBrands.slice(0, 6);

  if (visibleBrands.length === 0) {
    return (
      <div className="flex items-center justify-center py-10 text-muted-foreground text-sm">
        Brands will appear here
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2 sm:gap-3">
        {shownBrands.map((brand, index) => (
          <motion.button
            key={brand.id}
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ delay: index * 0.02 }}
            type="button"
            onClick={() => brand.enabled && brand.slug && navigate(`/brand/${brand.slug}`)}
            disabled={!brand.enabled}
            className={`bg-white rounded-xl border transition-all duration-300 flex flex-col items-center p-2 sm:p-3 ${
              brand.enabled
                ? "border-border hover:border-primary hover:shadow-elevated cursor-pointer group"
                : "border-border/50 opacity-50 cursor-not-allowed"
            }`}
          >
            <div className="w-full h-10 sm:h-12 flex items-center justify-center mb-1 overflow-hidden">
              {brand.image ? (
                <img
                  src={brand.image}
                  alt={brand.name || brand.slug}
                  className="max-h-8 sm:max-h-10 max-w-full object-contain group-hover:scale-105 transition-transform"
                  onError={(e) => { e.currentTarget.style.display = "none"; }}
                />
              ) : (
                <span className="text-sm sm:text-base font-bold text-primary group-hover:text-primary/80 transition-colors">
                  {getBrandInitials(brand.name || brand.slug)}
                </span>
              )}
            </div>
            <p className="text-[10px] sm:text-xs font-semibold text-foreground text-center line-clamp-1">
              {brand.name || brand.slug}
            </p>
          </motion.button>
        ))}
      </div>
      {!showAll && visibleBrands.length > 6 && (
        <div className="flex justify-center mt-4 sm:mt-6">
          <Button
            type="button"
            variant="outline"
            className="rounded-full px-6 sm:px-8 border-primary text-primary hover:bg-primary hover:text-white transition-all text-xs sm:text-sm h-8 sm:h-10"
            onClick={() => setShowAll(true)}
          >
            Show More <ChevronDown className="ml-1 h-3 w-3 sm:h-4 sm:w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
