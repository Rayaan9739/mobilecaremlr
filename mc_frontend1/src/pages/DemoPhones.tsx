import { useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ChevronRight, Search, Star } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useProducts } from "@/contexts/ProductContext";
import { Input } from "@/components/ui/input";
import {
  getCustomerProductListings,
  getProductDetailPath,
} from "@/utils/productVariants";

export default function DemoPhones() {
  const navigate = useNavigate();
  const { products } = useProducts();
  const [searchQuery, setSearchQuery] = useState("");

  const demoPhones = useMemo(() => {
    return getCustomerProductListings(products)
      .filter((product) => {
        const category = product.category?.toUpperCase().replace(/[\s-]+/g, "_");
        return category && category.includes("DEMO");
      })
      .filter((product) => {
        if (!searchQuery) return true;
        const query = searchQuery.toLowerCase();
        return (
          product.name?.toLowerCase().includes(query) ||
          product.brand?.toLowerCase().includes(query)
        );
      })
      .sort((a, b) => (b.totalSales || 0) - (a.totalSales || 0));
  }, [products, searchQuery]);

  return (
    <div className="min-h-screen bg-secondary">
      <Header />

      <main className="pt-48 md:pt-40 pb-16">
        <div className="container mx-auto px-4">
          {/* Breadcrumb */}
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2 text-sm text-muted-foreground mb-6"
          >
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-border bg-white text-foreground shadow-sm transition-colors hover:border-primary hover:text-primary"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <Link to="/" className="hover:text-primary transition-colors">
              Home
            </Link>
            <ChevronRight className="w-4 h-4" />
            <span className="text-foreground">Demo Phones</span>
          </motion.div>

          {/* Header */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8"
          >
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-foreground mb-1.5 md:mb-2 leading-tight">
              Demo Phones
            </h1>
            <p className="text-sm md:text-base text-muted-foreground">
              {demoPhones.length} products available
            </p>
          </motion.div>

          <div className="mb-6 max-w-sm">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search demo phones..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 rounded-full bg-white border-border focus-visible:ring-primary"
              />
            </div>
          </div>

          {demoPhones.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 lg:gap-6">
              <AnimatePresence>
                {demoPhones.map((product, index) => (
                  <motion.div
                    key={product.id}
                    layout
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.3, delay: index * 0.05 }}
                    className="h-full"
                  >
                    <button
                      type="button"
                      onClick={() => navigate(getProductDetailPath(product))}
                      className="w-full h-full flex flex-col bg-white rounded-lg sm:rounded-2xl border border-gray-200 hover:border-primary hover:shadow-lg transition-all duration-300 overflow-hidden group text-left cursor-pointer"
                    >
                      <div className="relative w-full bg-white overflow-hidden shrink-0" style={{ paddingBottom: "75%" }}>
                        <div className="absolute inset-0 flex items-center justify-center p-1.5 sm:p-5">
                          {Boolean(product.discount) && product.originalPrice && product.originalPrice > product.price && (
                            <div className="absolute top-1 right-1 z-10 bg-red-500 text-white text-[8px] sm:text-[10px] font-bold px-1 sm:px-2 py-0.5 rounded-sm sm:rounded-full">
                              -{Math.round(product.discount)}%
                            </div>
                          )}
                          {Boolean(product.rating) && (
                            <div className="absolute bottom-1 left-1 z-10 bg-white/95 backdrop-blur text-foreground text-[8px] sm:text-[10px] font-bold px-1 sm:px-2 py-0.5 rounded-sm sm:rounded-full flex items-center gap-0.5 shadow-sm border border-neutral-100">
                              <Star className="w-2 h-2 sm:w-2.5 sm:h-2.5 fill-amber-400 text-amber-400" />
                              {product.rating}
                            </div>
                          )}
                          <img
                            src={product.image || "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=400&h=500&fit=crop"}
                            alt={product.name}
                            className="max-w-full max-h-full object-contain transition-transform duration-500 group-hover:scale-105"
                            loading="lazy"
                          />
                        </div>
                      </div>
                      <div className="p-1.5 sm:p-4 flex flex-col flex-1 border-t border-gray-100 justify-between">
                        <h3 className="text-[10px] sm:text-xs md:text-sm font-medium sm:font-bold text-gray-800 mb-1 line-clamp-2 leading-snug uppercase tracking-wide">
                          {product.name}
                        </h3>
                        <div>
                          <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2 flex-wrap">
                            <span className="text-xs sm:text-base font-bold sm:font-black text-primary">
                              ₹{product.price.toLocaleString("en-IN")}
                            </span>
                            {Boolean(product.discount) && product.originalPrice && product.originalPrice > product.price && (
                              <span className="text-[9px] sm:text-xs text-muted-foreground line-through font-normal">
                                ₹{Math.round(product.originalPrice).toLocaleString("en-IN")}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          ) : (
            <div className="text-center py-20 bg-white rounded-3xl border border-border mt-8">
              <div className="w-24 h-24 bg-secondary/50 rounded-full flex items-center justify-center mx-auto mb-6">
                <Search className="w-12 h-12 text-muted-foreground/50" />
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">
                No Demo Phones Found
              </h3>
              <p className="text-muted-foreground">
                Check back later for new inventory.
              </p>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
