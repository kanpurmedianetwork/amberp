'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, CheckCircle2, AlertTriangle, ChevronDown, Package, X } from 'lucide-react';
import { Product, CompanyEntity } from '../../types';
import { getRegisteredProducts, getSuggestedHsn } from '../../lib/products';

interface ProductSelectProps {
  value: string;
  onSelectProduct: (product: Product, suggestedHsn: string) => void;
  company?: CompanyEntity | 'ALL';
  placeholder?: string;
  required?: boolean;
  className?: string;
  autoFocus?: boolean;
}

export function ProductSelect({
  value,
  onSelectProduct,
  company,
  placeholder = 'Search & select from Product Master...',
  required = true,
  className = '',
  autoFocus = false,
}: ProductSelectProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState(value || '');
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Sync internal query when value prop changes
  useEffect(() => {
    setQuery(value || '');
  }, [value]);

  // Load products catalog
  useEffect(() => {
    let isMounted = true;
    getRegisteredProducts(company).then((prods) => {
      if (isMounted) {
        setProducts(prods);
        setLoading(false);
      }
    });
    return () => {
      isMounted = false;
    };
  }, [company]);

  // Check if current value matches an existing registered product
  const matchedProduct = useMemo(() => {
    if (!value || products.length === 0) return null;
    const vClean = value.trim().toLowerCase();
    return products.find((p) => p.description.trim().toLowerCase() === vClean) || null;
  }, [value, products]);

  // Filter products based on search query
  const filteredProducts = useMemo(() => {
    if (!query.trim()) {
      return products.slice(0, 30); // Show first 30 products by default
    }
    const qClean = query.trim().toLowerCase();
    const parts = qClean.split(/\s+/).filter(Boolean);

    return products
      .filter((p) => {
        const desc = p.description.toLowerCase();
        const id = p.id.toLowerCase();
        const notes = (p.notes || '').toLowerCase();
        return parts.every((part) => desc.includes(part) || id.includes(part) || notes.includes(part));
      })
      .slice(0, 30);
  }, [products, query]);

  // Handle outside click to close dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        const qClean = query.trim().toLowerCase();
        const exact = qClean ? products.find((p) => p.description.trim().toLowerCase() === qClean) : null;
        if (exact && (!matchedProduct || matchedProduct.id !== exact.id)) {
          handleSelect(exact);
          return;
        }
        // If current query doesn't match a product, keep value or alert
        if (!matchedProduct && value) {
          setQuery(value);
        } else if (matchedProduct) {
          setQuery(matchedProduct.description);
        }
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [matchedProduct, value, query, products]);

  // Scroll highlighted item into view
  useEffect(() => {
    if (isOpen && listRef.current) {
      const activeEl = listRef.current.children[highlightedIndex] as HTMLElement;
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [highlightedIndex, isOpen]);

  const handleSelect = (prod: Product) => {
    setQuery(prod.description);
    setIsOpen(false);
    const suggestedHsn = getSuggestedHsn(prod.description);
    onSelectProduct(prod, suggestedHsn);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < filteredProducts.length - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isOpen && filteredProducts[highlightedIndex]) {
        handleSelect(filteredProducts[highlightedIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          type="text"
          required={required}
          value={query}
          autoFocus={autoFocus}
          onFocus={() => {
            setIsOpen(true);
            setHighlightedIndex(0);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            setHighlightedIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder={loading ? 'Loading product master...' : placeholder}
          className={`w-full px-2.5 py-1.5 pr-8 border rounded text-xs transition-colors focus:outline-none ${
            matchedProduct
              ? 'border-slate-300 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 bg-white font-medium text-slate-900'
              : value && !matchedProduct
              ? 'border-amber-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 bg-amber-50/30 text-amber-900'
              : 'border-slate-300 focus:border-orange-500 focus:ring-1 focus:ring-orange-500 bg-white'
          } ${className}`}
        />

        <div className="absolute right-2 flex items-center gap-1 pointer-events-none text-slate-400">
          {matchedProduct ? (
            <span title={`Matched in Product Master: ${matchedProduct.id}`}>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            </span>
          ) : value ? (
            <span title="Please select a registered product from Product Master">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            </span>
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </div>
      </div>

      {/* VERIFICATION BADGE BELOW INPUT */}
      {matchedProduct ? (
        <div className="mt-0.5 text-[10px] text-emerald-700 flex items-center gap-1">
          <span className="font-bold">{matchedProduct.id}</span>
          <span>&bull;</span>
          <span>{matchedProduct.company === 'AMBICA_PANELS' ? 'Ambica Panels' : 'Ambica Engineers'}</span>
          {matchedProduct.defaultPrice && matchedProduct.defaultPrice > 0 ? (
            <>
              <span>&bull;</span>
              <span className="font-mono font-semibold">₹ {matchedProduct.defaultPrice.toLocaleString('en-IN')}</span>
            </>
          ) : null}
          {matchedProduct.oldPrice && matchedProduct.oldPrice > 0 ? (
            <span className="font-mono text-slate-400 line-through">
              ₹ {matchedProduct.oldPrice.toLocaleString('en-IN')}
            </span>
          ) : null}
        </div>
      ) : value && !matchedProduct ? (
        <div className="mt-0.5 text-[10px] text-amber-700 flex items-center gap-1 font-semibold">
          <span>⚠️ Not in Product Master. Click here to select a registered product.</span>
        </div>
      ) : null}

      {/* DROPDOWN MENU */}
      {isOpen && (
        <div
          ref={listRef}
          className="absolute left-0 right-0 top-full mt-1 bg-white rounded-lg border border-slate-300 shadow-xl z-50 max-h-60 overflow-y-auto text-xs divide-y divide-slate-100"
        >
          <div className="p-2 bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 flex items-center justify-between font-semibold">
            <span>Product Master Catalog ({products.length} registered products)</span>
            <span className="text-[10px] text-slate-400">Select to fill description, rate & HSN</span>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-500 space-y-1">
              <Package className="w-6 h-6 text-slate-300 mx-auto" />
              <div className="font-bold text-slate-700">No matching product found</div>
              <div className="text-[11px] text-slate-500">
                Item modification is strictly restricted to products registered in Product Master.
              </div>
            </div>
          ) : (
            filteredProducts.map((prod, idx) => {
              const isSelected = matchedProduct?.id === prod.id;
              const isHighlighted = idx === highlightedIndex;

              return (
                <div
                  key={prod.id}
                  onClick={() => handleSelect(prod)}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  className={`p-2.5 cursor-pointer flex items-start justify-between gap-3 transition-colors ${
                    isHighlighted
                      ? 'bg-orange-50 text-orange-900'
                      : isSelected
                      ? 'bg-emerald-50 text-emerald-900'
                      : 'hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-xs text-slate-900 break-words">{prod.description}</div>
                    <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-500">
                      <span className="font-mono font-bold text-slate-700 bg-slate-100 px-1 py-0.2 rounded border border-slate-200">
                        {prod.id}
                      </span>
                      <span
                        className={`px-1 py-0.2 rounded font-bold uppercase text-[9px] border ${
                          prod.company === 'AMBICA_PANELS'
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            : 'bg-orange-50 text-orange-700 border-orange-200'
                        }`}
                      >
                        {prod.company === 'AMBICA_PANELS' ? 'AP' : 'AE'}
                      </span>
                      {prod.notes && <span className="truncate italic max-w-xs">{prod.notes}</span>}
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0">
                    {prod.defaultPrice && prod.defaultPrice > 0 ? (
                      <div className="font-mono font-bold text-slate-800 text-xs">
                        ₹ {prod.defaultPrice.toLocaleString('en-IN')}
                      </div>
                    ) : (
                      <div className="text-[10px] text-slate-400 font-medium">Rate on Request</div>
                    )}
                    {prod.oldPrice && prod.oldPrice > 0 ? (
                      <div className="font-mono text-[10px] text-slate-400 line-through">
                        Old: ₹ {prod.oldPrice.toLocaleString('en-IN')}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
