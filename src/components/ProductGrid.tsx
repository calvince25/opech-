"use client";

import React, { useState, useMemo, useEffect } from 'react';
import { PRODUCTS } from '../constants';
import { Product } from '../types';
import ProductCard from './ProductCard';
import { supabase } from '../lib/supabase';
import { Loader2 } from 'lucide-react';

const categories = ['All', 'Heels', 'Charms', 'Shoulder bags', 'Wallets', 'Leather Handbags', 'Crossbody Bags', 'Tote Bags', 'Clutch Bags', 'Sale', 'New Arrivals'];
interface ProductGridProps { initialCategory?: string; initialProducts?: Product[]; }

const ProductGrid: React.FC<ProductGridProps> = ({ initialCategory = 'All', initialProducts }) => {
  const [activeCategory, setActiveCategory] = useState(initialCategory);
  const hasInitialProducts = Array.isArray(initialProducts);
  const [dbProducts, setDbProducts] = useState<Product[]>(initialProducts || []);
  const [loading, setLoading] = useState(!hasInitialProducts);
  useEffect(() => { setActiveCategory(initialCategory); }, [initialCategory]);
  useEffect(() => {
    if (hasInitialProducts) { setLoading(false); return; }
    const fetchProducts = async () => {
      const { data, error } = await supabase.from('products').select('*').order('created_at', { ascending: false });
      setDbProducts(!error && data && data.length > 0 ? data : PRODUCTS);
      setLoading(false);
    };
    fetchProducts();
  }, [hasInitialProducts]);
  const filteredProducts = useMemo(() => activeCategory === 'All' ? dbProducts : dbProducts.filter((p) => p.category === activeCategory), [activeCategory, dbProducts]);

  return (
    <section id="products" className="bg-[#f7f4ee] py-24 lg:py-32">
      <div className="mx-auto max-w-[1480px] px-6 md:px-12">
        <div className="mb-16 flex flex-col gap-8 border-b border-[#ded8cf] pb-8 lg:flex-row lg:items-end lg:justify-between">
          <div><p className="eyebrow mb-4">The current edit</p><h2 className="text-5xl leading-none text-[#231f1b] md:text-7xl">The collection</h2></div>
          <p className="max-w-xs text-sm font-light leading-6 text-[#817970]">Considered silhouettes, tactile leathers and small details made for everyday rituals.</p>
        </div>
        <div className="no-scrollbar mb-14 flex gap-7 overflow-x-auto border-b border-[#ded8cf] pb-4">
          {categories.map((cat) => <button key={cat} onClick={() => setActiveCategory(cat)} className={`shrink-0 text-[10px] font-semibold uppercase tracking-[.2em] transition-colors ${activeCategory === cat ? 'text-[#a8644e]' : 'text-[#817970] hover:text-[#231f1b]'}`}>{cat}</button>)}
        </div>
        {loading ? <div className="flex justify-center py-20"><Loader2 className="h-7 w-7 animate-spin text-[#a8644e]" /></div> : filteredProducts.length > 0 ? <div className="-mx-6 grid grid-cols-2 sm:-mx-12 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{filteredProducts.map((product) => <ProductCard key={product.id} product={product} />)}</div> : <div className="border border-dashed border-[#ded8cf] py-20 text-center text-sm text-[#817970]">No pieces are available in this edit yet.</div>}
      </div>
    </section>
  );
};
export default ProductGrid;
