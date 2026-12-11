import React from 'react';

export interface ProductVariant {
  id: string;
  name: string;
  color?: string;
  image_url: string;
  stock_quantity?: number | null;
  reserved_quantity?: number;
}

export interface Product {
  id: string;
  name: string;
  tagline: string;
  description: string;
  long_description?: string;
  price: number;
  category: 'All' | 'Totes' | 'Shoulder bags' | 'Heels' | 'Charms' | 'Clutches' | 'Satchels' | 'Crossbody' | 'Bucket' | 'Weekender' | 'New Arrival' | 'Wallets' | 'Leather Handbags' | 'Crossbody Bags' | 'Tote Bags' | 'Clutch Bags' | 'Sale' | 'New Arrivals';
  image_url: string;
  gallery?: string[];
  features: string[];
  stock_quantity?: number | null;
  reserved_quantity?: number;
  variants?: ProductVariant[];
  selectedVariant?: ProductVariant;
  created_at?: string;
}

export interface ChatMessage { role: 'user' | 'model'; text: string; timestamp: number; }
export enum LoadingState { IDLE = 'IDLE', LOADING = 'LOADING', ERROR = 'ERROR', SUCCESS = 'SUCCESS' }
export type UserRole = 'admin' | 'client';
export interface Profile { id: string; email: string; role: UserRole; is_approved: boolean; created_at: string; }
export interface Review { id: string; product_id?: string; customer_name: string; rating: number; comment: string; status: 'pending' | 'published'; created_at: string; }
export interface ContactMessage { id: string; name: string; email: string; subject: string; message: string; status: 'unread' | 'read'; created_at: string; }
export interface BlogPost { id: string; title: string; excerpt: string; content: string; image_url: string; author_id: string; created_at: string; author_name?: string; slug?: string; meta_title?: string; meta_description?: string; category?: string; tags?: string[]; status?: 'draft' | 'published' | 'scheduled'; scheduled_at?: string | null; canonical_url?: string | null; draft_data?: Record<string, unknown> | null; draft_updated_at?: string | null; }
export interface SiteSettings { id: number; phone: string; email: string; address: string; instagram_url?: string; facebook_url?: string; whatsapp_number?: string; whatsapp_group_url?: string; tiktok_url?: string; updated_at: string; }
export interface Order { id: string; order_number?: string | null; customer_id?: string; customer_name?: string; customer_email?: string; phone_number: string; amount: number; items: any[]; shipping_address?: Record<string, unknown> | null; status: 'pending' | 'paid' | 'failed' | 'completed'; mpesa_receipt_number?: string; checkout_request_id?: string; notes?: string; payment_date?: string; payment_verified_at?: string | null; created_at: string; }
export type ViewState = { type: 'home' } | { type: 'product', product: Product } | { type: 'journal', article: BlogPost } | { type: 'checkout' } | { type: 'contact' } | { type: 'admin' } | { type: 'orders' } | { type: 'reviews' };
