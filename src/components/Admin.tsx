import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { LayoutDashboard, ShoppingBag, Users, Settings, Plus, Search, MoreVertical, TrendingUp, Clock, Package, DollarSign, Star, FileText, Check, X, Loader2, Mail, Trash2, Edit2, Shield, ShieldCheck, ShieldAlert, Menu, Bold, Heading2, Heading3, List, Link2, Type, Printer, Download } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { uploadFile } from '../lib/storage';
import { Profile, BlogPost, Review, ContactMessage, Product, SiteSettings } from '../types';

const ADMIN_WORKSPACE_KEY = 'mells-fashion-admin-workspace-v1';
const DEFAULT_BLOG_FORM = {
  title: '', slug: '', excerpt: '', content: '', image_url: '', meta_title: '', meta_description: '',
  category: 'General', tags: '', status: 'draft', scheduled_at: '', canonical_url: ''
};

export default function Admin() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [orderFilter, setOrderFilter] = useState<'all' | 'paid' | 'pending' | 'processing' | 'completed'>('all');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderSearchMessage, setOrderSearchMessage] = useState<string | null>(null);
  const [orderSearchLoading, setOrderSearchLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [variantUploadLoading, setVariantUploadLoading] = useState<number | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [productSaveMessage, setProductSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const blogContentRef = useRef<HTMLTextAreaElement>(null);
  const [workspaceRestored, setWorkspaceRestored] = useState(false);

  const searchOrderByNumber = async () => {
    const value = orderSearch.trim().toUpperCase();
    if (!value) { setOrderSearchMessage('Enter an order number such as MF-2026-000001.'); return; }
    setOrderSearchLoading(true); setOrderSearchMessage(null);
    const { data, error } = await supabase.from('orders').select('*').ilike('order_number', value).maybeSingle();
    if (error) setOrderSearchMessage('Search failed. Please try again.');
    else if (!data) { setOrders([]); setOrderSearchMessage(`No order found for ${value}.`); }
    else {
      const { data: events } = await supabase.from('order_events').select('*').eq('order_id', data.id).order('occurred_at', { ascending: true });
      setOrders([{ ...data, events: events || [] }]); setExpandedOrderId(data.id); setOrderSearchMessage(`Showing ${data.order_number || value}.`);
    }
    setOrderSearchLoading(false);
  };

  const clearOrderSearch = () => { setOrderSearch(''); setOrderSearchMessage(null); fetchData(); };

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [profilesRes, blogRes, productsRes, reviewsRes, messagesRes, settingsRes, ordersRes, eventsRes] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('blog_posts').select('*').order('created_at', { ascending: false }),
        supabase.from('products').select('*').order('created_at', { ascending: false }),
        supabase.from('reviews').select('*').order('created_at', { ascending: false }),
        supabase.from('contact_messages').select('*').order('created_at', { ascending: false }),
        supabase.from('site_settings').select('*').eq('id', 1).single(),
        supabase.from('orders').select('*').order('created_at', { ascending: false }),
        supabase.from('order_events').select('*').order('occurred_at', { ascending: true })
      ]);

      if (profilesRes.data) setProfiles(profilesRes.data);
      if (blogRes.data) setBlogPosts(blogRes.data);
      if (productsRes.data) setProducts(productsRes.data);
      if (reviewsRes.data) setReviews(reviewsRes.data);
      if (messagesRes.data) setMessages(messagesRes.data);
      if (settingsRes.data) setSiteSettings(settingsRes.data);
      if (ordersRes.data) {
        const events = eventsRes.data || [];
        setOrders(ordersRes.data.map((order: any) => ({ ...order, events: events.filter((event: any) => event.order_id === order.id) })));
      }
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Handlers for Users
  const handleApproveUser = async (userId: string, approved: boolean) => {
    setActionLoading(userId);
    const { error } = await supabase
      .from('profiles')
      .update({ is_approved: approved })
      .eq('id', userId);
    
    if (!error) {
      setProfiles(profiles.map(p => p.id === userId ? { ...p, is_approved: approved } : p));
    }
    setActionLoading(null);
  };

  const handlePromoteUser = async (userId: string, role: 'admin' | 'client') => {
    const action = role === 'admin' ? 'promote to Admin' : 'demote to Client';
    if (!confirm(`Are you sure you want to ${action} this user?`)) return;
    setActionLoading(userId);

    const updateData = role === 'admin' 
      ? { role, is_approved: true } 
      : { role, is_approved: false };

    const { error } = await supabase
      .from('profiles')
      .update(updateData)
      .eq('id', userId);
    
    if (error) {
      alert(`Failed to update role: ${error.message}`);
      console.error('Role update error:', error);
    } else {
      setProfiles(profiles.map(p => 
        p.id === userId ? { ...p, ...updateData } : p
      ));
    }
    setActionLoading(null);
  };

  // Handlers for Blog
  const [showBlogModal, setShowBlogModal] = useState(false);
  const [editingBlog, setEditingBlog] = useState<BlogPost | null>(null);
  const [blogForm, setBlogForm] = useState(DEFAULT_BLOG_FORM);
  const [blogDraftId, setBlogDraftId] = useState<string | null>(null);
  const [blogSaveState, setBlogSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [blogSaveError, setBlogSaveError] = useState<string | null>(null);
  const blogSaveInFlightRef = useRef(false);
  const blogSaveQueuedRef = useRef(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(ADMIN_WORKSPACE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Record<string, unknown>;
        if (typeof saved.activeTab === 'string') setActiveTab(saved.activeTab);
        if (typeof saved.orderFilter === 'string') setOrderFilter(saved.orderFilter as typeof orderFilter);
        if (typeof saved.showBlogModal === 'boolean') setShowBlogModal(saved.showBlogModal);
        if (saved.editingBlog && typeof saved.editingBlog === 'object') setEditingBlog(saved.editingBlog as BlogPost);
        if (typeof saved.blogDraftId === 'string') setBlogDraftId(saved.blogDraftId);
        if (saved.blogForm && typeof saved.blogForm === 'object') setBlogForm({ ...DEFAULT_BLOG_FORM, ...(saved.blogForm as Partial<typeof DEFAULT_BLOG_FORM>) });
      }
    } catch (error) {
      console.warn('Unable to restore admin workspace:', error);
    } finally {
      setWorkspaceRestored(true);
    }
  }, []);

  useEffect(() => {
    if (!workspaceRestored) return;
    try {
      window.localStorage.setItem(ADMIN_WORKSPACE_KEY, JSON.stringify({
        activeTab, orderFilter, showBlogModal, editingBlog, blogDraftId, blogForm
      }));
    } catch (error) {
      console.warn('Unable to persist admin workspace:', error);
    }
  }, [workspaceRestored, activeTab, orderFilter, showBlogModal, editingBlog, blogDraftId, blogForm]);

  const insertFormatting = (tag: string, endTag?: string) => {
    const textarea = blogContentRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = blogForm.content;
    const selection = text.substring(start, end);
    
    const before = text.substring(0, start);
    const after = text.substring(end);
    
    const tagToUse = tag;
    const closingTag = endTag || tag.replace('<', '</');
    
    const newContent = `${before}${tagToUse}${selection}${closingTag}${after}`;
    
    setBlogForm({ ...blogForm, content: newContent });
    
    // Reset focus and selection
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(
        start + tagToUse.length,
        end + tagToUse.length
      );
    }, 0);
  };

  const getBlogDraftData = (form = blogForm) => ({
    title: form.title,
    slug: form.slug || form.title.toLowerCase().replace(/ /g, '-').replace(/[^\w-]+/g, ''),
    excerpt: form.excerpt,
    content: form.content,
    image_url: form.image_url,
    meta_title: form.meta_title,
    meta_description: form.meta_description,
    category: form.category,
    tags: form.tags ? form.tags.split(',').map((tag: string) => tag.trim()).filter(Boolean) : [],
    status: form.status,
    scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
    canonical_url: form.canonical_url || null,
  });

  const saveBlogDraft = async (): Promise<boolean> => {
    if (!blogForm.title.trim()) return false;
    if (blogSaveInFlightRef.current) {
      blogSaveQueuedRef.current = true;
      return false;
    }
    blogSaveInFlightRef.current = true;
    setBlogSaveState('saving');
    setBlogSaveError(null);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Your admin session has expired. Please sign in again.');
      const draftData = getBlogDraftData();
      const draftTimestamp = new Date().toISOString();
      if (editingBlog?.id) {
        const { error } = await supabase.from('blog_posts').update({
          draft_data: draftData,
          draft_updated_at: draftTimestamp,
        }).eq('id', editingBlog.id);
        if (error) throw error;
        setBlogDraftId(editingBlog.id);
      } else if (blogDraftId) {
        const { error } = await supabase.from('blog_posts').update({ ...draftData, status: 'draft' }).eq('id', blogDraftId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('blog_posts').insert([{
          ...draftData,
          status: 'draft',
          author_id: user.id,
          author_name: 'Mel\'s Fashion Admin',
          draft_data: null,
          draft_updated_at: null,
        }]).select('*').single();
        if (error) throw error;
        setBlogDraftId(data.id);
        setEditingBlog(data as BlogPost);
      }
      setBlogSaveState('saved');
      return true;
    } catch (error: any) {
      setBlogSaveState('error');
      setBlogSaveError(error.message || 'Unable to save this draft. Your changes remain in this browser until you retry.');
      console.error('Blog autosave error:', error);
      return false;
    } finally {
      blogSaveInFlightRef.current = false;
      if (blogSaveQueuedRef.current) {
        blogSaveQueuedRef.current = false;
        window.setTimeout(() => { void saveBlogDraft(); }, 0);
      }
    }
  };

  useEffect(() => {
    if (!showBlogModal || !blogForm.title.trim()) return;
    const timer = window.setTimeout(() => { void saveBlogDraft(); }, 900);
    return () => window.clearTimeout(timer);
  }, [showBlogModal, blogForm]);

  useEffect(() => {
    const flushDraft = () => {
      if (document.visibilityState === 'hidden' && showBlogModal && blogForm.title.trim()) void saveBlogDraft();
    };
    document.addEventListener('visibilitychange', flushDraft);
    return () => document.removeEventListener('visibilitychange', flushDraft);
  }, [showBlogModal, blogForm]);

  const handleOpenBlogModal = (post?: any) => {
    setBlogSaveState('idle');
    setBlogSaveError(null);
    if (post) {
      setEditingBlog(post);
      setBlogDraftId(post.id);
      const draft = post.draft_data && typeof post.draft_data === 'object' ? post.draft_data : {};
      setBlogForm({
        title: String(draft.title ?? post.title ?? ''),
        slug: String(draft.slug ?? post.slug ?? ''),
        excerpt: String(draft.excerpt ?? post.excerpt ?? ''),
        content: String(draft.content ?? post.content ?? ''),
        image_url: String(draft.image_url ?? post.image_url ?? ''),
        meta_title: String(draft.meta_title ?? post.meta_title ?? ''),
        meta_description: String(draft.meta_description ?? post.meta_description ?? ''),
        category: String(draft.category ?? post.category ?? 'General'),
        tags: Array.isArray(draft.tags) ? draft.tags.join(', ') : (Array.isArray(post.tags) ? post.tags.join(', ') : (post.tags || '')),
        status: String(draft.status ?? post.status ?? 'draft'),
        scheduled_at: draft.scheduled_at ? new Date(String(draft.scheduled_at)).toISOString().slice(0, 16) : (post.scheduled_at ? new Date(post.scheduled_at).toISOString().slice(0, 16) : ''),
        canonical_url: String(draft.canonical_url ?? post.canonical_url ?? '')
      });
    } else {
      setEditingBlog(null);
      setBlogDraftId(null);
      setBlogForm(DEFAULT_BLOG_FORM);
    }
    setShowBlogModal(true);
  };

  const handleSaveBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading('save-blog');
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      try {
        const data = { ...getBlogDraftData(), status: 'published' as const, author_id: user.id, author_name: 'Mel\'s Fashion Admin', draft_data: null, draft_updated_at: null };
        const { data: savedPost, error } = editingBlog
          ? await supabase.from('blog_posts').update(data).eq('id', editingBlog.id).select('*').single()
          : await supabase.from('blog_posts').insert([data]).select('*').single();
        if (error) throw error;
        setEditingBlog(savedPost as BlogPost);
        setBlogDraftId(savedPost.id);
        setBlogSaveState('saved');
        alert('Post published successfully!');
        setShowBlogModal(false);
        fetchData();
      } catch (err: any) {
        setBlogSaveState('error');
        setBlogSaveError(err.message || 'Unable to publish this post.');
        alert('Error: ' + (err.message || 'Unknown error'));
        console.error('Blog publish error:', err);
      }
    } else {
      setBlogSaveState('error');
      setBlogSaveError('You must be logged in as an admin.');
    }
    setActionLoading(null);
  };

  const handleSaveBlogDraft = async () => {
    const saved = await saveBlogDraft();
    if (saved) alert('Draft saved successfully. It remains unpublished.');
  };

  const handleDeletePost = async (postId: string) => {
    if (!confirm('Are you sure you want to delete this post?')) return;
    setActionLoading(postId);
    const { error } = await supabase.from('blog_posts').delete().eq('id', postId);
    if (!error) setBlogPosts(blogPosts.filter(p => p.id !== postId));
    setActionLoading(null);
  };

  // Handlers for Products
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState<Partial<Product>>({
    name: '', tagline: '', description: '', long_description: '', price: 0, stock_quantity: 0, category: 'Clutches' as any, image_url: '', gallery: [], features: [], variants: []
  });

  const handleOpenProductModal = (product?: Product) => {
    setProductSaveMessage(null);
    if (product) {
      setEditingProduct(product);
      setProductForm(product);
    } else {
      setEditingProduct(null);
      setProductForm({ name: '', tagline: '', description: '', long_description: '', price: 0, stock_quantity: 0, category: 'Clutches' as any, image_url: '', gallery: [], features: [], variants: [] });
      setImagePreview(null);
      setSelectedFile(null);
    }
    setShowProductModal(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleVariantFileChange = async (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setVariantUploadLoading(index);
      const imageUrl = await uploadFile(file, 'products');
      setProductForm((current) => ({
        ...current,
        variants: (current.variants || []).map((variant, variantIndex) => variantIndex === index ? { ...variant, image_url: imageUrl } : variant),
      }));
    } catch (error: any) {
      setProductSaveMessage({ type: 'error', text: `Colour image upload failed: ${error.message || 'Unknown error'}` });
    } finally {
      setVariantUploadLoading(null);
      e.target.value = '';
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading('save-product');
    setProductSaveMessage(null);
    
    try {
      let finalImageUrl = productForm.image_url;

      // Handle file upload if a new file is selected
      if (selectedFile) {
        setUploadLoading(true);
        finalImageUrl = await uploadFile(selectedFile, 'products');
        setUploadLoading(false);
      }

      if (!finalImageUrl) {
        alert('Please provide an image for the product');
        setActionLoading(null);
        return;
      }

      const submissionData = {
        name: productForm.name,
        tagline: productForm.tagline,
        description: productForm.description,
        long_description: productForm.long_description,
        price: Number(productForm.price),
        stock_quantity: productForm.stock_quantity,
        category: productForm.category,
        image_url: finalImageUrl,
        gallery: productForm.gallery || [],
        features: productForm.features || [],
        variants: (productForm.variants || []).map((variant: any) => ({ ...variant, stock_quantity: variant.stock_quantity == null ? null : Number(variant.stock_quantity), reserved_quantity: Number(variant.reserved_quantity || 0) })),
      };
      if (!Number.isFinite(submissionData.price) || submissionData.price < 0) {
        throw new Error('Price must be a nonnegative number.');
      }
      if (productForm.stock_quantity != null && (!Number.isInteger(Number(productForm.stock_quantity)) || Number(productForm.stock_quantity) < 0)) {
        throw new Error('Stock quantity must be a nonnegative whole number.');
      }
      if (editingProduct && productForm.stock_quantity != null && Number(productForm.stock_quantity) < Number(editingProduct.reserved_quantity || 0)) {
        throw new Error(`Stock cannot be lower than the ${editingProduct.reserved_quantity} units currently reserved.`);
      }

      if (editingProduct) {
        const { data: { session } } = await supabase.auth.getSession();
        const response = await fetch(`/api/admin/products/${editingProduct.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
          },
          body: JSON.stringify(submissionData),
        });
        const result = await response.json();
        if (!response.ok || !result.product) throw new Error(result.message || 'Unable to save product.');
        setProducts((current) => current.map((product) => product.id === editingProduct.id ? result.product : product));
        setShowProductModal(false);
        setProductSaveMessage({ type: 'success', text: `Product saved successfully at KES ${Number(result.product.price).toLocaleString()}.` });
        router.refresh();
      } else {
        const { error } = await supabase.from('products').insert(submissionData);
        if (error) throw error;
        setShowProductModal(false);
        fetchData();
        setProductSaveMessage({ type: 'success', text: 'Product created successfully.' });
      }
    } catch (err: any) {
      setProductSaveMessage({ type: 'error', text: `Error saving product: ${err.message || 'Unknown error'}` });
    } finally {
      setActionLoading(null);
      setUploadLoading(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!confirm('Are you sure you want to delete this product?')) return;
    setActionLoading(productId);
    const { error } = await supabase.from('products').delete().eq('id', productId);
    if (!error) setProducts(products.filter(p => p.id !== productId));
    setActionLoading(null);
  };

  // Handlers for Settings
  const handleUpdateSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteSettings) return;
    setActionLoading('update-settings');
    const { error } = await supabase.from('site_settings').update(siteSettings).eq('id', 1);
    if (!error) {
      alert('Settings updated successfully');
    }
    setActionLoading(null);
  };

  // Handlers for Reviews
  const handleToggleReviewStatus = async (reviewId: string, currentStatus: string) => {
    setActionLoading(reviewId);
    const newStatus = currentStatus === 'published' ? 'pending' : 'published';
    const { error } = await supabase.from('reviews').update({ status: newStatus }).eq('id', reviewId);
    if (!error) {
      setReviews(reviews.map(r => r.id === reviewId ? { ...r, status: newStatus as any } : r));
    }
    setActionLoading(null);
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!confirm('Are you sure you want to delete this review?')) return;
    setActionLoading(reviewId);
    const { error } = await supabase.from('reviews').delete().eq('id', reviewId);
    if (!error) setReviews(reviews.filter(r => r.id !== reviewId));
    setActionLoading(null);
  };

  // Handlers for Messages
  const handleMarkMessageRead = async (messageId: string) => {
    setActionLoading(messageId);
    const { error } = await supabase.from('contact_messages').update({ status: 'read' }).eq('id', messageId);
    if (!error) {
      setMessages(messages.map(m => m.id === messageId ? { ...m, status: 'read' } : m));
    }
    setActionLoading(null);
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!confirm('Are you sure you want to permanently delete this message?')) return;
    setActionLoading(messageId);
    const { error } = await supabase.from('contact_messages').delete().eq('id', messageId);
    if (!error) {
      setMessages(messages.filter(m => m.id !== messageId));
    }
    setActionLoading(null);
  };

  const handleUpdateOrderStatus = async (orderId: string, newStatus: string) => {
    setActionLoading(orderId);
    const { error } = await supabase.from('orders').update({ status: newStatus }).eq('id', orderId);
    if (error) {
      alert(`Error updating order: ${error.message}\nIf this is a constraint error, please ensure '${newStatus}' is added to the status check constraint in your Supabase database.`);
    } else {
      setOrders(orders.map(o => o.id === orderId ? { ...o, status: newStatus } : o));
      // Notification delivery is best-effort and never blocks the admin status update.
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        void fetch('/api/orders/notify', {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId, status: newStatus }),
        }).catch((notificationError) => console.error('Delivery notification skipped:', notificationError));
      }
    }
    setActionLoading(null);
  };

  const handleRetryPaidOrderEmails = async (orderId: string) => {
    setActionLoading(`email-${orderId}`);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Your admin session has expired. Please sign in again.');
      const response = await fetch('/api/orders/email-retry', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Email retry failed.');
      alert(`Email retry completed. Customer: ${result.customerSent ? 'sent' : 'not sent'}; administrator: ${result.administratorSent ? 'sent' : 'not sent'}.`);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Email retry failed.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!confirm('Are you sure you want to delete this order?')) return;
    setActionLoading(orderId);
    const { error } = await supabase.from('orders').delete().eq('id', orderId);
    if (error) {
      alert(`Error deleting order: ${error.message}`);
    } else {
      setOrders(orders.filter(o => o.id !== orderId));
    }
    setActionLoading(null);
  };

  const handleDeleteUser = async (userId: string) => {
    if (!confirm('Are you sure you want to delete this user profile? This will not delete their auth account.')) return;
    setActionLoading(userId);
    const { error } = await supabase.from('profiles').delete().eq('id', userId);
    if (error) {
      alert(`Error deleting profile: ${error.message}`);
    } else {
      setProfiles(profiles.filter(p => p.id !== userId));
    }
    setActionLoading(null);
  };

  const lowStockProducts = products.filter((product) => product.stock_quantity != null && Number(product.stock_quantity) <= 3);
  const visibleOrders = orderFilter === 'all' ? orders : orders.filter((order) => orderFilter === 'completed' ? ['completed', 'delivered'].includes(order.status) : order.status === orderFilter);
  const stats = [
    { label: 'Net sales', value: `KES ${orders.filter(o => o.status === 'paid' || o.status === 'completed').reduce((acc, curr) => acc + Number(curr.amount), 0).toLocaleString()}`, icon: DollarSign, color: 'text-emerald-700', bg: 'bg-emerald-50', tab: 'dashboard' },
    { label: 'Total orders', value: orders.length.toString(), icon: ShoppingBag, color: 'text-sky-700', bg: 'bg-sky-50', tab: 'dashboard' },
    { label: 'Products', value: products.length.toString(), icon: Package, color: 'text-violet-700', bg: 'bg-violet-50', tab: 'products' },
    { label: 'Customers', value: profiles.length.toString(), icon: Users, color: 'text-amber-700', bg: 'bg-amber-50', tab: 'customers' },
    { label: 'Low stock', value: lowStockProducts.length.toString(), icon: TrendingUp, color: 'text-rose-700', bg: 'bg-rose-50', tab: 'products' },
  ];
  const navigationGroups = [
    { label: 'Workspace', items: [{ id: 'dashboard', label: 'Overview', icon: LayoutDashboard }] },
    { label: 'Sales & orders', items: [
      { id: 'all-orders', label: 'All orders', icon: ShoppingBag, filter: 'all' as const },
      { id: 'paid-orders', label: 'Paid orders', icon: Check, filter: 'paid' as const },
      { id: 'pending-orders', label: 'Pending orders', icon: Clock, filter: 'pending' as const },
      { id: 'processing-orders', label: 'Processing', icon: Loader2, filter: 'processing' as const },
      { id: 'completed-orders', label: 'Completed / delivered', icon: Check, filter: 'completed' as const },
    ] },
    { label: 'Catalog', items: [{ id: 'products', label: 'Product management', icon: Package }] },
    { label: 'Customers', items: [{ id: 'customers', label: 'Customer directory', icon: Users }] },
    { label: 'Marketing & content', items: [{ id: 'blog', label: 'Blog / journal', icon: FileText }, { id: 'reviews', label: 'Customer reviews', icon: Star }] },
    { label: 'Communications', items: [{ id: 'messages', label: 'Contact messages', icon: Mail }] },
    { label: 'Store configuration', items: [{ id: 'settings', label: 'Store settings', icon: Settings }] },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-stone-50">
        <Loader2 className="w-8 h-8 animate-spin text-stone-900" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-stone-50">
      {/* Sidebar Overlay for Mobile */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Premium Dark Sidebar */}
      <aside className={`
        w-72 bg-[#1e1c19] min-h-screen flex flex-col fixed top-0 left-0 h-full z-40 transition-transform duration-300 ease-in-out
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        md:translate-x-0 md:flex
      `}>
        <div className="px-8 py-10 border-b border-white/5 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold text-stone-400 uppercase tracking-[0.4em] mb-2">Mel's Fashion</p>
            <p className="text-xl font-serif italic text-white lowercase">Maison d'Admin</p>
          </div>
          <button 
            onClick={() => setIsSidebarOpen(false)}
            className="md:hidden p-2 text-stone-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-4 py-7 space-y-7">
          {navigationGroups.map((group) => (
            <div key={group.label}>
              <p className="px-4 mb-2 text-[9px] font-bold uppercase tracking-[0.24em] text-stone-500">{group.label}</p>
              <div className="space-y-1">
                {group.items.map((item) => (
                  <button key={item.id} onClick={() => { setActiveTab(item.id === 'all-orders' || item.id.endsWith('-orders') ? 'dashboard' : item.id); if (item.filter) setOrderFilter(item.filter); setIsSidebarOpen(false); }} className={`w-full flex items-center gap-3 px-4 py-3 text-left text-[11px] font-bold transition-colors uppercase tracking-[0.12em] border-l-2 ${activeTab === item.id || (item.filter && activeTab === 'dashboard' && orderFilter === item.filter) ? 'border-white bg-white text-stone-950' : 'border-transparent text-stone-400 hover:border-stone-600 hover:bg-white/5 hover:text-white'}`}>
                    <item.icon className="w-4 h-4 flex-shrink-0" />{item.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="p-8 border-t border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-stone-800 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4 text-stone-400" />
            </div>
            <span className="text-[10px] font-bold text-stone-500 uppercase tracking-widest">Verified Admin</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 md:ml-72 p-4 sm:p-6 md:p-10 lg:p-14">
        {/* Mobile Header */}
        <div className="md:hidden flex items-center justify-between mb-4 pb-4 border-b border-stone-200">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setIsSidebarOpen(true)}
              className="p-2 -ml-2 text-stone-600 hover:text-stone-900 transition-colors"
            >
              <Menu className="w-6 h-6" />
            </button>
            <p className="text-sm font-serif italic text-stone-900">Maison d'Admin</p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-stone-100 flex items-center justify-center">
            <ShieldCheck className="w-4 h-4 text-stone-400" />
          </div>
        </div>

        <div className="md:hidden grid grid-cols-2 gap-2 pb-6">
          {[{ id: 'dashboard', label: 'Overview', icon: LayoutDashboard }, { id: 'products', label: 'Catalog', icon: Package }, { id: 'customers', label: 'Customers', icon: Users }, { id: 'messages', label: 'Messages', icon: Mail }].map((item) => (
            <button key={item.id} onClick={() => setActiveTab(item.id)} className={`flex items-center gap-2 px-3 py-3 border text-left text-[10px] font-bold uppercase tracking-widest ${activeTab === item.id ? 'bg-stone-950 text-white border-stone-950' : 'bg-white text-stone-600 border-stone-200'}`}><item.icon className="w-4 h-4" />{item.label}</button>
          ))}
        </div>
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12">
          <div>
            <span className="text-[10px] font-bold text-stone-400 uppercase tracking-[0.28em] mb-2 block">Mells Fashion CMS / {activeTab === 'dashboard' ? 'Sales & orders' : activeTab}</span>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-serif text-stone-900 capitalize">
              {activeTab === 'dashboard' ? 'Overview' : activeTab === 'products' ? 'Product management' : activeTab}
            </h1>
          </div>
          
          <div className="flex gap-4">
            {activeTab === 'products' && !showProductModal && (
              <button onClick={() => handleOpenProductModal()} className="px-8 py-3 bg-stone-900 text-white rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-stone-800 transition-all shadow-xl">
                + Nouveau Produit
              </button>
            )}
            {activeTab === 'blog' && !showBlogModal && (
              <button onClick={() => handleOpenBlogModal()} className="px-8 py-3 bg-stone-900 text-white rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-stone-800 transition-all shadow-xl">
                + Nouveau Journal
              </button>
            )}
          </div>
        </header>

        {productSaveMessage && (
          <div
            role={productSaveMessage.type === 'error' ? 'alert' : 'status'}
            className={`mb-8 rounded-xl border px-5 py-4 text-sm font-semibold ${productSaveMessage.type === 'error' ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}
          >
            {productSaveMessage.text}
          </div>
        )}

        {activeTab === 'dashboard' && (
          <div className="space-y-12">
            {/* Elegant Stat Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-8">
              {stats.map((stat) => (
                <button 
                  key={stat.label} 
                  onClick={() => setActiveTab(stat.tab)}
                  className="group bg-white p-6 md:p-8 rounded-2xl md:rounded-2xl border border-stone-100 shadow-sm hover:shadow-2xl hover:-translate-y-1 transition-all text-left"
                >
                  <div className={`w-10 h-10 md:w-12 md:h-12 ${stat.bg} ${stat.color} rounded-xl md:rounded-2xl flex items-center justify-center mb-4 md:mb-6 transition-transform group-hover:scale-110`}>
                    <stat.icon className="w-5 h-5 md:w-6 md:h-6" />
                  </div>
                  <p className="text-[9px] md:text-[10px] text-stone-400 font-bold uppercase tracking-[0.2em] mb-1 md:mb-2">{stat.label}</p>
                  <p className="text-xl md:text-3xl font-serif text-stone-900 tracking-tight">{stat.value}</p>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
              {[['all', 'All orders'], ['paid', 'Paid'], ['pending', 'Pending'], ['completed', 'Completed']].map(([value, label]) => <button key={value} onClick={() => setOrderFilter(value as any)} className={`border px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest ${orderFilter === value ? 'border-stone-950 bg-stone-950 text-white' : 'border-stone-200 bg-white text-stone-500 hover:border-stone-500'}`}>{label}<span className="block mt-1 text-lg font-serif normal-case tracking-normal">{value === 'all' ? orders.length : value === 'completed' ? orders.filter(o => ['completed', 'delivered'].includes(o.status)).length : orders.filter(o => o.status === value).length}</span></button>)}
            </div>

            <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden mb-6 p-6">
              <div className="flex flex-col md:flex-row gap-3">
                <input value={orderSearch} onChange={(event) => setOrderSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void searchOrderByNumber(); }} placeholder="MF-2026-000001" aria-label="Search Order by Number" className="flex-1 border border-stone-200 px-4 py-3 text-sm uppercase tracking-widest" />
                <button onClick={() => void searchOrderByNumber()} disabled={orderSearchLoading} className="bg-stone-900 text-white px-6 py-3 text-[10px] font-bold uppercase tracking-widest">{orderSearchLoading ? 'Searching…' : 'Search Order by Number'}</button>
                <button onClick={clearOrderSearch} className="border border-stone-300 px-5 py-3 text-[10px] font-bold uppercase tracking-widest">Clear</button>
              </div>
              {orderSearchMessage && <p role="status" className="mt-3 text-sm text-stone-600">{orderSearchMessage}</p>}
            </div>

            <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-stone-100 flex items-center justify-between">
                <h3 className="font-serif font-bold">Recent Orders</h3>
                <button onClick={() => setOrderFilter('all')} className="text-[10px] font-bold uppercase tracking-widest text-stone-500 hover:text-stone-900">View all orders</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-stone-50 text-stone-500 font-medium">
                    <tr>
                      <th className="px-6 py-4">Order Number</th>
                      <th className="px-6 py-4">Customer</th>
                      <th className="px-6 py-4">Product</th>
                      <th className="px-6 py-4">Delivery Phone Number</th>
                      <th className="px-6 py-4">Amount</th>
                      <th className="px-6 py-4">Status</th>
                      <th className="px-6 py-4"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {visibleOrders.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-6 py-8 text-center text-stone-500">No orders yet.</td>
                      </tr>
                    ) : visibleOrders.map((order) => {
                      const shipping = order.shipping_address && typeof order.shipping_address === 'object' ? order.shipping_address : {};
                      const customerName = String(shipping.name || 'Customer').trim().split(/\s+/)[0] || 'Customer';
                      const deliveryPhone = String(shipping.phone || '').trim();
                      const isExpanded = expandedOrderId === order.id;
                      return (
                        <React.Fragment key={order.id}>
                          <tr
                            onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                            className="hover:bg-stone-50 transition-colors cursor-pointer"
                            aria-expanded={isExpanded}
                          >
                            <td className="px-6 py-4 font-medium break-words max-w-[120px]">{order.order_number || `${order.id.slice(0, 8)}...`}</td>
                            <td className="px-6 py-4">{customerName}</td>
                            <td className="px-6 py-4 max-w-[200px] truncate">{order.items?.map((i: any) => i.name).join(', ')}</td>
                            <td className="px-6 py-4">{deliveryPhone || <span className="text-stone-400 italic">Not recorded</span>}</td>
                            <td className="px-6 py-4">KES {Number(order.amount).toLocaleString()}</td>
                            <td className="px-6 py-4">
                              <span className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
                                order.status === 'paid' ? 'bg-green-100 text-green-700' :
                                order.status === 'completed' ? 'bg-blue-100 text-blue-700' :
                                order.status === 'pending' ? 'bg-amber-100 text-amber-700' :
                                'bg-red-100 text-red-700'
                              }`}>
                                {order.status}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                {order.status !== 'completed' && (
                                  <button
                                    onClick={(event) => { event.stopPropagation(); handleUpdateOrderStatus(order.id, 'completed'); }}
                                    disabled={actionLoading === order.id}
                                    className="text-xs px-2 py-1 bg-stone-100 font-bold hover:bg-stone-200 text-stone-600 rounded whitespace-nowrap disabled:opacity-50"
                                  >
                                    {actionLoading === order.id ? <Loader2 className="w-3 h-3 animate-spin inline mr-1" /> : <Check className="w-3 h-3 inline mr-1" />}
                                    Mark Complete
                                  </button>
                                )}
                                {(order.status === 'paid' || order.status === 'completed') && (
                                  <button
                                    onClick={(event) => { event.stopPropagation(); handleRetryPaidOrderEmails(order.id); }}
                                    disabled={actionLoading === `email-${order.id}`}
                                    className="text-xs px-2 py-1 bg-stone-100 font-bold hover:bg-stone-200 text-stone-600 rounded whitespace-nowrap disabled:opacity-50"
                                  >
                                    {actionLoading === `email-${order.id}` ? <Loader2 className="w-3 h-3 animate-spin inline mr-1" /> : <Mail className="w-3 h-3 inline mr-1" />}
                                    Retry Emails
                                  </button>
                                )}
                                <button
                                  onClick={(event) => { event.stopPropagation(); handleDeleteOrder(order.id); }}
                                  disabled={actionLoading === order.id}
                                  className="text-red-400 hover:text-red-600 disabled:opacity-50"
                                  title="Delete Order"
                                >
                                  {actionLoading === order.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                </button>
                                <MoreVertical className="w-4 h-4 text-stone-400" />
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-stone-50/70">
                              <td colSpan={7} className="px-6 py-5">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3 text-sm">
                                  <div><span className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Payment</span><p className="text-stone-800">{order.status === 'paid' || order.status === 'completed' ? 'Verified / Paid' : 'Not verified'}</p></div>
                                  <div><span className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Payment verified (EAT)</span><p className="text-stone-800">{order.payment_verified_at ? new Intl.DateTimeFormat('en-KE', { timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(order.payment_verified_at)) : 'Not recorded'}</p></div>
                                  <div className="md:col-span-2"><span className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Products</span><div className="mt-1 space-y-1">{(order.items || []).map((item: any, index: number) => <p key={index} className="text-stone-800">{item.name || 'Item'} × {item.quantity || 0} — KES {Number(item.price || 0).toLocaleString()}{(item.selectedColor || item.color) ? ` · Colour: ${item.selectedColor || item.color}` : ''}</p>)}</div></div>
                                  <div className="md:col-span-2 border-t border-stone-200 pt-3 mt-2"><span className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Order history</span><div className="mt-2 space-y-1">{(order.events || []).map((event: any) => <p key={event.id} className="text-xs text-stone-600">{new Intl.DateTimeFormat('en-KE', { timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(event.occurred_at))} EAT — {event.event_type === 'status_changed' ? `${event.from_status || '—'} → ${event.to_status || '—'}` : event.event_type.replace('_', ' ')}</p>)}</div></div>
                                  <div><span className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Full Name</span><p className="text-stone-800">{shipping.name || 'Not recorded'}</p></div>
                                  <div><span className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Delivery Phone Number</span><p className="text-stone-800">{deliveryPhone || 'Not recorded on this order'}</p></div>
                                  <div><span className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Email</span><p className="text-stone-800 break-all">{shipping.email || 'Not recorded'}</p></div>
                                  <div><span className="text-[10px] font-bold uppercase tracking-widest text-stone-400">City</span><p className="text-stone-800">{shipping.city || 'Not recorded'}</p></div>
                                  <div className="md:col-span-2"><span className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Delivery Address</span><p className="text-stone-800">{shipping.address || 'Not recorded'}</p></div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'products' && (
          <div className="space-y-6">
            {showProductModal ? (
              <div className="bg-white rounded-xl border border-stone-200 shadow-sm p-8">
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-xl font-serif font-bold">{editingProduct ? 'Edit Product' : 'Add New Product'}</h3>
                  <button onClick={() => setShowProductModal(false)} className="text-stone-400 hover:text-stone-600">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <form onSubmit={handleSaveProduct} className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-xs font-bold uppercase tracking-widest">Product Name</label>
                      <input 
                        required
                        value={productForm.name}
                        onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none"
                        placeholder="e.g. Nairobi NightClutch"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold uppercase tracking-widest">Price (KES)</label>
                      <input 
                        required
                        type="number"
                        value={productForm.price}
                        onChange={(e) => setProductForm({ ...productForm, price: Number(e.target.value) })}
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold uppercase tracking-widest">Stock Quantity</label>
                      <input
                        required
                        min="0"
                        step="1"
                        type="number"
                        value={productForm.stock_quantity ?? ''}
                        onChange={(e) => setProductForm({ ...productForm, stock_quantity: e.target.value === '' ? null : Number(e.target.value) })}
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none"
                      />
                      <p className="text-[10px] text-stone-400">Available stock = quantity minus active reservations.</p>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold uppercase tracking-widest">Category</label>
                      <select 
                        value={productForm.category}
                        onChange={(e) => setProductForm({ ...productForm, category: e.target.value as any })}
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none text-sm font-bold uppercase tracking-widest"
                      >
                        {['All', 'Heels', 'Charms', 'Shoulder bags', 'Wallets', 'Leather Handbags', 'Crossbody Bags', 'Tote Bags', 'Clutch Bags', 'Totes', 'Clutches', 'Satchels', 'Crossbody', 'Bucket', 'Weekender', 'New Arrival', 'Sale', 'New Arrivals'].map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>
                  <div className="space-y-4">
                    <label className="text-xs font-bold uppercase tracking-widest block">Product Image</label>
                    <div className="flex flex-col gap-4">
                      {imagePreview || productForm.image_url ? (
                        <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-stone-100 border border-stone-200">
                          <img 
                            src={imagePreview || productForm.image_url} 
                            alt="Preview" 
                            className="w-full h-full object-contain object-center"
                          />
                          <button 
                            type="button"
                            onClick={() => { setSelectedFile(null); setImagePreview(null); setProductForm({ ...productForm, image_url: '' }); }}
                            className="absolute top-2 right-2 p-2 bg-white/80 backdrop-blur-sm text-red-600 rounded-lg hover:bg-white transition-all shadow-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="w-full aspect-video rounded-xl border-2 border-dashed border-stone-200 flex flex-col items-center justify-center bg-stone-50 p-6 text-center">
                          <Plus className="w-8 h-8 text-stone-300 mb-2" />
                          <p className="text-sm text-stone-500 font-medium italic">Click to upload elegant, high-quality product photo</p>
                          <p className="text-[10px] text-stone-400 mt-1 uppercase tracking-wider font-bold">Recommended: JPG, PNG • Max 5MB</p>
                        </div>
                      )}
                      
                      <div className="relative group">
                        <input 
                          type="file" 
                          accept="image/*"
                          onChange={handleFileChange}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                        />
                        <div className="w-full py-3 px-4 bg-stone-100 text-stone-700 rounded-lg text-sm font-bold uppercase tracking-widest text-center group-hover:bg-stone-200 transition-all font-serif">
                          {uploadLoading ? 'Uploading...' : (selectedFile || productForm.image_url ? 'Change Image' : 'Select Image from Device')}
                        </div>
                      </div>
                      
                      <p className="text-[10px] text-stone-400 uppercase tracking-widest font-bold text-center">
                        Images are automatically optimized for performance & sharp quality
                      </p>
                    </div>
                  </div>
                  </div>
                  <div className="space-y-4 border border-stone-200 p-5 bg-stone-50">
                    <div className="flex items-center justify-between"><div><label className="text-xs font-bold uppercase tracking-widest">Colour variations</label><p className="text-[10px] text-stone-400 mt-1">Use this only when the same product is available in more than one colour.</p></div><button type="button" onClick={() => setProductForm({ ...productForm, variants: [...(productForm.variants || []), { id: crypto.randomUUID(), name: '', color: '#b7aa9a', image_url: '', stock_quantity: 0, reserved_quantity: 0 }] })} className="border border-stone-900 px-3 py-2 text-[10px] font-bold uppercase tracking-widest">Add colour</button></div>
                    {(productForm.variants || []).map((variant: any, index: number) => <div key={variant.id || index} className="border border-stone-200 bg-white p-4 space-y-4"><div className="grid grid-cols-1 md:grid-cols-[1fr_120px_120px_auto] gap-3 items-end"><div><label className="text-[10px] font-bold uppercase tracking-widest">Name</label><input required value={variant.name || ''} onChange={(e) => setProductForm({ ...productForm, variants: (productForm.variants || []).map((item: any, i: number) => i === index ? { ...item, name: e.target.value } : item) })} className="w-full px-3 py-2 bg-white border border-stone-200" placeholder="Cognac" /></div><div><label className="text-[10px] font-bold uppercase tracking-widest">Colour</label><input type="color" value={variant.color || '#b7aa9a'} onChange={(e) => setProductForm({ ...productForm, variants: (productForm.variants || []).map((item: any, i: number) => i === index ? { ...item, color: e.target.value } : item) })} className="w-full h-10 bg-white border border-stone-200" /></div><div><label className="text-[10px] font-bold uppercase tracking-widest">Stock</label><input type="number" min="0" value={variant.stock_quantity ?? 0} onChange={(e) => setProductForm({ ...productForm, variants: (productForm.variants || []).map((item: any, i: number) => i === index ? { ...item, stock_quantity: Number(e.target.value) } : item) })} className="w-full px-3 py-2 bg-white border border-stone-200" /></div><button type="button" onClick={() => setProductForm({ ...productForm, variants: (productForm.variants || []).filter((_: any, i: number) => i !== index) })} className="h-10 border border-red-200 text-red-700 px-3 text-[10px] font-bold uppercase">Remove</button></div><div className="flex items-center gap-4">{variant.image_url ? <div className="relative h-24 w-24 overflow-hidden border border-stone-200 bg-stone-100"><img src={variant.image_url} alt={`${variant.name || 'Colour'} preview`} className="h-full w-full object-contain" /><button type="button" onClick={() => setProductForm({ ...productForm, variants: (productForm.variants || []).map((item: any, i: number) => i === index ? { ...item, image_url: '' } : item) })} className="absolute right-1 top-1 bg-white p-1 text-red-600 shadow" aria-label={`Remove ${variant.name || 'colour'} image`}><Trash2 className="h-3 w-3" /></button></div> : <div className="flex h-24 w-24 items-center justify-center border-2 border-dashed border-stone-200 bg-stone-50"><Plus className="h-6 w-6 text-stone-300" /></div>}<div className="relative group"><input required={!variant.image_url} type="file" accept="image/*" onChange={(e) => void handleVariantFileChange(index, e)} className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0" /><div className="border border-stone-900 px-4 py-3 text-center text-[10px] font-bold uppercase tracking-widest">{variantUploadLoading === index ? 'Uploading...' : variant.image_url ? 'Replace colour image' : 'Select image from device'}</div></div><p className="text-[10px] text-stone-400">JPG or PNG, up to 5MB. Stored in Supabase Storage.</p></div></div>)}
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-widest">Tagline</label>
                    <input 
                      required
                      value={productForm.tagline}
                      onChange={(e) => setProductForm({ ...productForm, tagline: e.target.value })}
                      className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none"
                      placeholder="e.g. Elegance in the city."
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-widest">Description</label>
                    <textarea 
                      required
                      value={productForm.description}
                      onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                      className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none h-20"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-widest">Long Description</label>
                    <textarea 
                      value={productForm.long_description}
                      onChange={(e) => setProductForm({ ...productForm, long_description: e.target.value })}
                      className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none h-32"
                    />
                  </div>
                  <div className="flex justify-end gap-4">
                    <button type="button" onClick={() => setShowProductModal(false)} className="px-6 py-3 text-sm font-bold uppercase tracking-widest text-stone-500">Cancel</button>
                    <button type="submit" disabled={actionLoading === 'save-product'} className="px-8 py-3 bg-stone-900 text-white rounded-lg text-sm font-bold uppercase tracking-widest hover:bg-stone-800 transition-colors disabled:opacity-50 flex items-center gap-2">
                      {actionLoading === 'save-product' ? <Loader2 className="w-4 h-4 animate-spin" /> : (editingProduct ? 'Update Product' : 'Add Product')}
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-stone-100 flex items-center justify-between">
                  <h3 className="font-serif font-bold">Product Inventory</h3>
                  <button onClick={() => handleOpenProductModal()} className="text-stone-900 text-sm font-bold flex items-center gap-2 hover:opacity-70 transition-opacity">
                    <Plus className="w-4 h-4" /> Add Product
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-stone-50 text-stone-500 font-medium">
                      <tr>
                        <th className="px-6 py-4">Product</th>
                        <th className="px-6 py-4">Category</th>
                        <th className="px-6 py-4">Price</th>
                        <th className="px-6 py-4">Stock</th>
                        <th className="px-6 py-4">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {products.map((product) => (
                        <tr key={product.id} className="hover:bg-stone-50 transition-colors">
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <img src={product.image_url} alt={product.name} className="w-10 h-10 object-contain object-center rounded" />
                              <span className="font-medium">{product.name}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4">{product.category}</td>
                          <td className="px-6 py-4">KES {product.price.toLocaleString()}</td>
                          <td className={`px-6 py-4 font-bold ${product.stock_quantity === 0 ? 'text-red-600' : 'text-stone-700'}`}>{product.stock_quantity == null ? 'Not initialized' : `${product.stock_quantity - (product.reserved_quantity || 0)} available`}</td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <button onClick={() => handleOpenProductModal(product)} className="text-stone-400 hover:text-stone-600"><Edit2 className="w-4 h-4" /></button>
                              <button onClick={() => handleDeleteProduct(product.id)} className="text-red-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'blog' && (
          <div className="space-y-4">
            {showBlogModal ? (
              <div className="bg-white border border-stone-200 shadow-sm rounded-2xl overflow-hidden">
                <div className="flex items-center justify-between px-8 py-6 border-b border-stone-100 bg-stone-50/50">
                  <div>
                    <h3 className="text-xl font-serif font-bold text-stone-900">{editingBlog ? 'Update Journal' : 'Write New Story'}</h3>
                    <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-stone-400" role="status">
                      {blogSaveState === 'saving' ? 'Saving…' : blogSaveState === 'saved' ? 'All changes saved' : blogSaveState === 'error' ? 'Save failed — your changes are still open' : 'Draft workspace'}
                    </p>
                    {blogSaveError && <p className="mt-1 text-xs text-red-700" role="alert">{blogSaveError}</p>}
                  </div>
                  <button onClick={() => setShowBlogModal(false)} className="text-stone-400 hover:text-stone-600">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <form onSubmit={handleSaveBlog} className="p-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
                  <div className="lg:col-span-2 space-y-6">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Post Title *</label>
                      <input 
                        required
                        value={blogForm.title}
                        onChange={(e) => setBlogForm({ ...blogForm, title: e.target.value })}
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none font-serif text-lg"
                        placeholder="Enter post title here"
                      />
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Custom Slug (URL)</label>
                        <input 
                          value={blogForm.slug}
                          onChange={(e) => setBlogForm({ ...blogForm, slug: e.target.value })}
                          className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none font-mono text-xs"
                          placeholder="auto-generated-from-title"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Featured Image URL *</label>
                        <input 
                          required
                          value={blogForm.image_url}
                          onChange={(e) => setBlogForm({ ...blogForm, image_url: e.target.value })}
                          className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none text-xs"
                          placeholder="https://images.unsplash.com/..."
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Category *</label>
                        <select 
                          value={blogForm.category}
                          onChange={(e) => setBlogForm({ ...blogForm, category: e.target.value })}
                          className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none text-xs"
                        >
                          <option value="General">General (The Journal)</option>
                          <option value="Leather Education">Leather Education</option>
                          <option value="Leather Care">Leather Care</option>
                          <option value="Buying Guides">Buying Guides</option>
                          <option value="Fashion & Styling">Fashion & Styling</option>
                          <option value="Kenyan Craftsmanship">Kenyan Craftsmanship</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Tags (comma separated)</label>
                        <input 
                          value={blogForm.tags}
                          onChange={(e) => setBlogForm({ ...blogForm, tags: e.target.value })}
                          className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none text-xs"
                          placeholder="leather, care, handbags, nairobi"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Excerpt (Short Summary) *</label>
                      <textarea 
                        required
                        rows={3}
                        value={blogForm.excerpt}
                        onChange={(e) => setBlogForm({ ...blogForm, excerpt: e.target.value })}
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none text-sm resize-none"
                        placeholder="Short summary shown in the blog listing..."
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-stone-400">Post Content *</label>
                        <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-lg">
                          <button 
                            type="button"
                            onClick={() => insertFormatting('<h2>', '</h2>')}
                            title="Sub-heading (H2)"
                            className="p-1.5 hover:bg-white rounded transition-colors text-stone-600 hover:text-stone-950"
                          >
                            <Heading2 className="w-3.5 h-3.5" />
                          </button>
                          <button 
                            type="button"
                            onClick={() => insertFormatting('<h3>', '</h3>')}
                            title="Small Heading (H3)"
                            className="p-1.5 hover:bg-white rounded transition-colors text-stone-600 hover:text-stone-950"
                          >
                            <Heading3 className="w-3.5 h-3.5" />
                          </button>
                          <div className="w-px h-3 bg-stone-200 mx-1" />
                          <button 
                            type="button"
                            onClick={() => insertFormatting('<b>', '</b>')}
                            title="Bold"
                            className="p-1.5 hover:bg-white rounded transition-colors text-stone-600 hover:text-stone-950"
                          >
                            <Bold className="w-3.5 h-3.5" />
                          </button>
                          <button 
                            type="button"
                            onClick={() => insertFormatting('<ul>\n  <li>', '</li>\n</ul>')}
                            title="Bullet List"
                            className="p-1.5 hover:bg-white rounded transition-colors text-stone-600 hover:text-stone-950"
                          >
                            <List className="w-3.5 h-3.5" />
                          </button>
                          <button 
                            type="button"
                            onClick={() => insertFormatting('<a href="#" target="_blank">', '</a>')}
                            title="Insert Link"
                            className="p-1.5 hover:bg-white rounded transition-colors text-stone-600 hover:text-stone-950"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                          </button>
                          <div className="w-px h-3 bg-stone-200 mx-1" />
                          <button 
                            type="button"
                            onClick={() => insertFormatting('<p>', '</p>')}
                            title="Paragraph"
                            className="p-1.5 hover:bg-white rounded transition-colors text-stone-600 hover:text-stone-950"
                          >
                            <Type className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <textarea 
                        required
                        ref={blogContentRef}
                        rows={15}
                        value={blogForm.content}
                        onChange={(e) => setBlogForm({ ...blogForm, content: e.target.value })}
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none text-base font-serif leading-relaxed"
                        placeholder="Write your beautiful story here... Use the toolbar above to add structure."
                      />
                      <p className="text-[10px] text-stone-400 italic">Pro Tip: Use Headings (H2/H3) to separate your story into professional segments.</p>
                    </div>
                  </div>

                  <div className="space-y-6">
                    <div className="bg-stone-50 p-6 rounded-2xl border border-stone-100 space-y-6">
                      <div className="flex items-center gap-2 mb-2">
                        <Star className="w-4 h-4 text-stone-400" />
                        <span className="text-[10px] font-bold uppercase tracking-widest text-stone-600">SEO Configuration</span>
                      </div>
                      
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <label className="text-[9px] font-bold uppercase tracking-widest text-stone-400">Meta Title</label>
                          <input 
                            value={blogForm.meta_title}
                            onChange={(e) => setBlogForm({ ...blogForm, meta_title: e.target.value })}
                            className="w-full px-3 py-2 bg-white border border-stone-200 rounded-md focus:ring-1 focus:ring-stone-900 outline-none text-xs"
                            placeholder="SEO Optimized Title"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[9px] font-bold uppercase tracking-widest text-stone-400">Meta Description</label>
                          <textarea 
                            rows={3}
                            value={blogForm.meta_description}
                            onChange={(e) => setBlogForm({ ...blogForm, meta_description: e.target.value })}
                            className="w-full px-3 py-2 bg-white border border-stone-200 rounded-md focus:ring-1 focus:ring-stone-900 outline-none text-xs resize-none"
                            placeholder="SEO Optimized Description (approx 160 chars)"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[9px] font-bold uppercase tracking-widest text-stone-400">Status</label>
                          <select 
                            value={blogForm.status}
                            onChange={(e) => setBlogForm({ ...blogForm, status: e.target.value })}
                            className="w-full px-3 py-2 bg-white border border-stone-200 rounded-md focus:ring-1 focus:ring-stone-900 outline-none text-xs"
                          >
                            <option value="published">Published</option>
                            <option value="draft">Draft</option>
                            <option value="scheduled">Scheduled</option>
                          </select>
                        </div>
                        {blogForm.status === 'scheduled' && (
                          <div className="space-y-2">
                            <label className="text-[9px] font-bold uppercase tracking-widest text-stone-400">Scheduled Date & Time</label>
                            <input 
                              type="datetime-local"
                              value={blogForm.scheduled_at}
                              onChange={(e) => setBlogForm({ ...blogForm, scheduled_at: e.target.value })}
                              className="w-full px-3 py-2 bg-white border border-stone-200 rounded-md focus:ring-1 focus:ring-stone-900 outline-none text-xs"
                            />
                          </div>
                        )}
                        <div className="space-y-2">
                          <label className="text-[9px] font-bold uppercase tracking-widest text-stone-400">Canonical URL</label>
                          <input 
                            value={blogForm.canonical_url}
                            onChange={(e) => setBlogForm({ ...blogForm, canonical_url: e.target.value })}
                            className="w-full px-3 py-2 bg-white border border-stone-200 rounded-md focus:ring-1 focus:ring-stone-900 outline-none text-xs"
                            placeholder="https://www.mellsfashion.co.ke/..."
                          />
                        </div>
                      </div>

                      <div className="pt-6 border-t border-stone-200 flex flex-col gap-3">
                        <button type="submit" disabled={!!actionLoading} className="w-full py-4 bg-stone-950 text-white rounded-xl font-bold uppercase tracking-widest text-[10px] shadow-lg hover:shadow-2xl transition-all flex items-center justify-center gap-2">
                          {actionLoading === 'save-blog' ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : 'Publish Story'}
                        </button>
                        <button type="button" onClick={() => void handleSaveBlogDraft()} disabled={!!actionLoading} className="w-full py-3 border border-stone-300 text-stone-700 rounded-xl font-bold uppercase tracking-widest text-[10px] hover:border-stone-900 transition-all">Save Draft</button>
                        <button type="button" onClick={() => setShowBlogModal(false)} className="w-full py-3 text-stone-400 font-bold uppercase tracking-widest text-[10px] hover:text-stone-900 transition-colors">
                          Cancel
                        </button>
                      </div>
                    </div>

                    {blogForm.image_url && (
                      <div className="rounded-2xl overflow-hidden shadow-xl aspect-video relative">
                        <img src={blogForm.image_url} alt="Preview" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                        <span className="absolute bottom-4 left-4 text-white text-[10px] font-bold uppercase tracking-widest opacity-80">Cover Preview</span>
                      </div>
                    )}
                  </div>
                </form>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
                <div className="px-8 py-6 border-b border-stone-100 flex items-center justify-between">
                  <h3 className="font-serif font-bold text-stone-900">Journal Management</h3>
                  <div className="flex items-center gap-4">
                    <button onClick={fetchData} className="p-2 text-stone-400 hover:text-stone-900 transition-colors" title="Refresh list">
                      <TrendingUp className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleOpenBlogModal()} className="text-stone-900 text-xs font-bold uppercase tracking-widest flex items-center gap-2 hover:opacity-70 transition-opacity">
                      <Plus className="w-4 h-4" /> Add New Story
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-stone-50 text-stone-500 font-medium">
                      <tr>
                        <th className="px-8 py-4">Title</th>
                        <th className="px-8 py-4">Slug</th>
                        <th className="px-8 py-4">Status</th>
                        <th className="px-8 py-4">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {blogPosts.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-8 py-20 text-center">
                            <FileText className="w-8 h-8 text-stone-200 mx-auto mb-4" />
                            <p className="text-stone-400 font-serif italic">No stories found. Create your first story to see it here.</p>
                          </td>
                        </tr>
                      ) : (
                        blogPosts.map((post) => (
                          <tr key={post.id} className="hover:bg-stone-50 transition-colors group">
                            <td className="px-8 py-4 font-serif font-medium text-stone-900">{post.title}</td>
                            <td className="px-8 py-4 font-mono text-xs text-stone-400">/{post.slug}</td>
                            <td className="px-8 py-4">
                               <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest ${post.status === 'published' ? 'bg-emerald-100 text-emerald-700' : post.status === 'scheduled' ? 'bg-amber-100 text-amber-700' : 'bg-stone-100 text-stone-600'}`}>
                                  <div className={`w-1 h-1 rounded-lg ${post.status === 'published' ? 'bg-emerald-500' : post.status === 'scheduled' ? 'bg-amber-500' : 'bg-stone-500'}`} /> {post.status || 'draft'}
                               </span>
                            </td>
                            <td className="px-8 py-4">
                              <div className="flex items-center gap-4">
                                <button onClick={() => handleOpenBlogModal(post)} className="text-stone-400 hover:text-stone-950 transition-colors">
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleDeletePost(post.id)} disabled={actionLoading === post.id} className="text-stone-400 hover:text-red-600 transition-colors disabled:opacity-50">
                                  {actionLoading === post.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'reviews' && (
          <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-stone-100">
              <h3 className="font-serif font-bold">Customer Reviews</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-stone-50 text-stone-500 font-medium">
                  <tr>
                    <th className="px-6 py-4">Customer</th>
                    <th className="px-6 py-4">Rating</th>
                    <th className="px-6 py-4">Comment</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {reviews.map((review) => (
                    <tr key={review.id} className="hover:bg-stone-50 transition-colors">
                      <td className="px-6 py-4 font-medium">{review.customer_name}</td>
                      <td className="px-6 py-4">
                        <div className="flex">
                          {[...Array(5)].map((_, i) => (
                            <Star key={i} className={`w-3 h-3 ${i < review.rating ? 'fill-stone-800 text-stone-800' : 'text-stone-200'}`} />
                          ))}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-stone-500 max-w-xs truncate">{review.comment}</td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
                          review.status === 'published' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
                        }`}>
                          {review.status}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <button onClick={() => handleToggleReviewStatus(review.id, review.status)} className="p-2 bg-stone-50 rounded-lg hover:bg-stone-100">
                            {review.status === 'published' ? <X className="w-4 h-4" /> : <Check className="w-4 h-4" />}
                          </button>
                          <button onClick={() => handleDeleteReview(review.id)} className="p-2 text-red-400 hover:text-red-600">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'messages' && (
          <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-stone-100">
              <h3 className="font-serif font-bold">Contact Messages</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-stone-50 text-stone-500 font-medium">
                  <tr>
                    <th className="px-6 py-4">From</th>
                    <th className="px-6 py-4">Subject</th>
                    <th className="px-6 py-4">Date</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {messages.map((msg) => (
                    <tr key={msg.id} className={`hover:bg-stone-50 transition-colors ${msg.status === 'unread' ? 'bg-stone-50/50 font-medium' : ''}`}>
                      <td className="px-6 py-4">
                        <div className="flex flex-col">
                          <span>{msg.name}</span>
                          <span className="text-xs text-stone-400">{msg.email}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">{msg.subject}</td>
                      <td className="px-6 py-4">{new Date(msg.created_at).toLocaleDateString()}</td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
                          msg.status === 'unread' ? 'bg-blue-100 text-blue-700' : 'bg-stone-100 text-stone-500'
                        }`}>
                          {msg.status}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <button onClick={() => handleMarkMessageRead(msg.id)} disabled={msg.status === 'read'} className="text-stone-400 hover:text-stone-600 disabled:opacity-30">
                            <Check className="w-4 h-4" />
                          </button>
                          <button onClick={() => handleDeleteMessage(msg.id)} className="text-red-400 hover:text-red-600">
                             <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'customers' && (
          <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-stone-100">
              <h3 className="font-serif font-bold">User Approvals</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-stone-50 text-stone-500 font-medium">
                  <tr>
                    <th className="px-6 py-4">Email</th>
                    <th className="px-6 py-4">Role</th>
                    <th className="px-6 py-4">Joined</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {profiles.map((p) => (
                    <tr key={p.id} className="hover:bg-stone-50 transition-colors">
                      <td className="px-6 py-4 font-medium">{p.email}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Role Badge */}
                      <span className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
                        p.role === 'admin' 
                          ? 'bg-purple-100 text-purple-700' 
                          : 'bg-stone-100 text-stone-500'
                      }`}>
                        {p.role}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      {/* Promote to Admin */}
                      {p.role === 'client' && (
                        <button 
                          onClick={() => handlePromoteUser(p.id, 'admin')}
                          disabled={actionLoading === p.id}
                          className="flex items-center gap-1 px-3 py-1.5 bg-purple-50 text-purple-700 rounded-lg hover:bg-purple-100 transition-colors disabled:opacity-50 text-xs font-bold uppercase tracking-wider"
                          title="Promote to Admin"
                        >
                          {actionLoading === p.id 
                            ? <Loader2 className="w-3 h-3 animate-spin" /> 
                            : <Shield className="w-3 h-3" />
                          }
                          Make Admin
                        </button>
                      )}

                      {/* Demote to Client */}
                      {p.role === 'admin' && (
                        <button 
                          onClick={() => handlePromoteUser(p.id, 'client')}
                          disabled={actionLoading === p.id}
                          className="flex items-center gap-1 px-3 py-1.5 bg-amber-50 text-amber-700 rounded-lg hover:bg-amber-100 transition-colors disabled:opacity-50 text-xs font-bold uppercase tracking-wider"
                          title="Demote to Client"
                        >
                          {actionLoading === p.id 
                            ? <Loader2 className="w-3 h-3 animate-spin" /> 
                            : <ShieldAlert className="w-3 h-3" />
                          }
                          Demote
                        </button>
                      )}

                      <button 
                        onClick={() => handleDeleteUser(p.id)}
                        disabled={actionLoading === p.id}
                        className="flex items-center gap-1 px-3 py-1.5 bg-red-50 text-red-700 rounded-lg hover:bg-red-100 transition-colors disabled:opacity-50 text-xs font-bold uppercase tracking-wider"
                        title="Delete User"
                      >
                        {actionLoading === p.id 
                          ? <Loader2 className="w-3 h-3 animate-spin" /> 
                          : <Trash2 className="w-3 h-3" />
                        }
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )}

        {activeTab === 'settings' && siteSettings && (
          <div className="bg-white rounded-xl border border-stone-200 shadow-sm p-8">
            <div className="flex items-center gap-4 mb-8">
              <div className="p-3 bg-stone-100 rounded-lg">
                <Settings className="w-6 h-6 text-stone-600" />
              </div>
              <div>
                <h3 className="text-xl font-serif font-bold">Store Settings</h3>
                <p className="text-stone-500 text-sm">Manage dynamic contact info and socials</p>
              </div>
            </div>
            
            <form onSubmit={handleUpdateSettings} className="space-y-8 max-w-2xl">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-widest">Contact Phone</label>
                  <input 
                    value={siteSettings.phone}
                    onChange={(e) => setSiteSettings({ ...siteSettings, phone: e.target.value })}
                    className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-widest">Contact Email</label>
                  <input 
                    value={siteSettings.email}
                    onChange={(e) => setSiteSettings({ ...siteSettings, email: e.target.value })}
                    className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none"
                  />
                </div>
              </div>
              
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-widest">Workshop Address</label>
                <input 
                  value={siteSettings.address}
                  onChange={(e) => setSiteSettings({ ...siteSettings, address: e.target.value })}
                  className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-widest">Instagram URL</label>
                  <input 
                    value={siteSettings.instagram_url || ''}
                    onChange={(e) => setSiteSettings({ ...siteSettings, instagram_url: e.target.value })}
                    className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none"
                    placeholder="https://instagram.com/..."
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-widest">Facebook URL</label>
                  <input 
                    value={siteSettings.facebook_url || ''}
                    onChange={(e) => setSiteSettings({ ...siteSettings, facebook_url: e.target.value })}
                    className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none"
                    placeholder="https://facebook.com/..."
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-widest">TikTok URL</label>
                  <input 
                    value={siteSettings.tiktok_url || ''}
                    onChange={(e) => setSiteSettings({ ...siteSettings, tiktok_url: e.target.value })}
                    className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none"
                    placeholder="https://tiktok.com/@..."
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-widest">WhatsApp Number</label>
                  <input 
                    value={siteSettings.whatsapp_number || ''}
                    onChange={(e) => setSiteSettings({ ...siteSettings, whatsapp_number: e.target.value })}
                    className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none"
                    placeholder="e.g. 254700000000"
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <label className="text-xs font-bold uppercase tracking-widest">WhatsApp Group URL</label>
                  <input 
                    value={siteSettings.whatsapp_group_url || ''}
                    onChange={(e) => setSiteSettings({ ...siteSettings, whatsapp_group_url: e.target.value })}
                    className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-lg focus:ring-2 focus:ring-stone-900 outline-none"
                    placeholder="https://chat.whatsapp.com/..."
                  />
                </div>
              </div>

              <div className="flex justify-end pt-4">
                <button type="submit" disabled={actionLoading === 'update-settings'} className="px-8 py-4 bg-stone-900 text-white rounded-lg text-sm font-bold uppercase tracking-widest hover:bg-stone-800 transition-colors disabled:opacity-50 flex items-center gap-2">
                  {actionLoading === 'update-settings' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save Changes'}
                </button>
              </div>
            </form>

            {/* Google Review Print Insert Toolkit */}
            <div className="mt-12 border-t border-stone-200 pt-12">
              <style dangerouslySetInnerHTML={{ __html: `
                @media print {
                  body * {
                    visibility: hidden;
                  }
                  #review-insert-card, #review-insert-card * {
                    visibility: visible;
                  }
                  #review-insert-card {
                    position: absolute;
                    left: 50% !important;
                    top: 10% !important;
                    transform: translateX(-50%) !important;
                    width: 400px !important;
                    border: 2px dashed #1c1917 !important;
                    box-shadow: none !important;
                  }
                }
              `}} />

              <div className="flex items-center gap-4 mb-6">
                <div className="p-3 bg-stone-100 rounded-lg">
                  <Star className="w-6 h-6 text-stone-600 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-xl font-serif font-bold">Packaging & Review QR Toolkit</h3>
                  <p className="text-stone-500 text-sm">Download or print premium review prompts for customer packaging inserts</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                <div className="space-y-6">
                  <div className="bg-stone-50 border border-stone-200 rounded-xl p-6 space-y-4">
                    <h4 className="font-serif font-bold text-stone-900">How to use this Toolkit</h4>
                    <p className="text-stone-600 text-sm leading-relaxed">
                      To boost customer reviews and improve your AI visibility/local search SEO, place high-quality physical insert cards in every customer bag or package.
                    </p>
                    <ul className="space-y-2 text-stone-600 text-sm pl-4 list-disc">
                      <li>Print the pre-formatted cards below on premium thick textured paper.</li>
                      <li>Punch a small hole and tie with leather twine to bag straps.</li>
                      <li>Slip them inside internal pockets as a premium thank-you note.</li>
                    </ul>
                  </div>

                  <div className="flex flex-wrap gap-4">
                    <button 
                      type="button"
                      onClick={() => window.print()}
                      className="px-6 py-3 bg-stone-900 text-white rounded-lg text-sm font-bold uppercase tracking-widest hover:bg-stone-800 transition-all flex items-center gap-2"
                    >
                      <Printer className="w-4 h-4" />
                      Print Card Insert
                    </button>
                    <a 
                      href="/google-review-qr.png" 
                      download="mel-fashion-google-review-qr.png"
                      className="px-6 py-3 bg-white border border-stone-200 text-stone-800 rounded-lg text-sm font-bold uppercase tracking-widest hover:bg-stone-50 transition-all flex items-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      Download QR Code
                    </a>
                  </div>
                </div>

                {/* Printable card preview */}
                <div id="review-insert-card" className="bg-white border-2 border-stone-800 rounded-xl p-8 max-w-sm mx-auto shadow-md relative overflow-hidden font-serif select-none">
                  {/* Decorative leather border */}
                  <div className="absolute inset-2 border border-dashed border-stone-300 pointer-events-none rounded-lg" />
                  
                  <div className="text-center space-y-6 relative z-10 py-2">
                    <div className="font-serif text-xs tracking-widest uppercase text-stone-500">
                      Mel&apos;s Fashion
                    </div>
                    
                    <h3 className="text-xl font-bold text-stone-900 leading-tight">
                      Thank You for supporting local Kenyan craftsmanship!
                    </h3>
                    
                    <p className="font-sans text-[11px] text-stone-600 leading-relaxed max-w-xs mx-auto">
                      Each piece is meticulously handcrafted in Nairobi using premium local leather. Your feedback helps us support more local artisans.
                    </p>

                    <div className="flex justify-center my-4">
                      <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl shadow-sm">
                        <img 
                          src="/google-review-qr.png" 
                          alt="Google Review QR Code" 
                          className="w-32 h-32 object-contain"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <p className="text-xs uppercase tracking-widest font-bold font-sans text-stone-800">
                        Scan to share your feedback
                      </p>
                      <p className="text-[10px] text-stone-400 font-sans">
                        Let others know about your experience
                      </p>
                    </div>

                    <div className="flex justify-center gap-1 text-amber-500">
                      {[...Array(5)].map((_, i) => (
                        <Star key={i} className="w-3 h-3 fill-current" />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
