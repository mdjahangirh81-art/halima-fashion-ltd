import { useMemo, useState } from 'react';
import {
  Award,
  Bell,
  Calendar,
  CheckCircle,
  Edit3,
  Factory,
  Heart,
  ImagePlus,
  Newspaper,
  PartyPopper,
  Pin,
  Plus,
  Trash2,
  User as UserIcon,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  FEED_DEPARTMENTS,
  type FactoryFeedPost,
  type FeedPostCategory,
  type RolePermissions,
  type UserAccount,
  type WorkerProfile,
} from '../types/factory';
import { useLanguage } from '../lib/i18n';
import { ModalShell } from './ModalShell';

interface FactoryFeedProps {
  posts: FactoryFeedPost[];
  workers: WorkerProfile[];
  user: UserAccount | null;
  permissions: RolePermissions | null;
  onCreatePost: (
    data: Omit<
      FactoryFeedPost,
      | 'id'
      | 'createdAt'
      | 'updatedAt'
      | 'createdBy'
      | 'updatedBy'
      | 'likesCount'
      | 'celebrationsCount'
      | 'authorName'
      | 'authorRole'
    >
  ) => Promise<void>;
  onUpdatePost: (
    id: string,
    patch: Partial<
      Omit<
        FactoryFeedPost,
        'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'
      >
    >
  ) => Promise<void>;
  onDeletePost: (id: string) => Promise<void>;
  onLikePost: (id: string) => Promise<void>;
  onCelebratePost?: (id: string) => Promise<void>;
}

async function compressFeedImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid JPG, PNG, or WebP image file.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Image file must be under 12 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function categoryMeta(category: FeedPostCategory, lang: 'en' | 'bn') {
  switch (category) {
    case 'operator_spotlight':
      return {
        label: lang === 'bn' ? 'অপারেটর ও কর্মী সম্মাননা' : 'Worker / Operator Spotlight',
        badgeClass: 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-200 border-amber-200 dark:border-amber-800',
        icon: Award,
      };
    case 'owner_update':
      return {
        label: lang === 'bn' ? 'মালিকপক্ষের বার্তা' : 'Executive / Owner Update',
        badgeClass: 'bg-[#0B162C] text-[#EBDDC0] dark:bg-[#C9A45C] dark:text-[#0B162C]',
        icon: CheckCircle,
      };
    case 'milestone':
      return {
        label: lang === 'bn' ? 'উৎপাদন মাইলফলক' : 'Production Milestone',
        badgeClass: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800',
        icon: Award,
      };
    case 'operational_notice':
      return {
        label: lang === 'bn' ? 'কাজের নির্দেশনা ও মূল্যায়ন' : 'Operational Notice / Appraisal',
        badgeClass: 'bg-blue-100 text-blue-900 dark:bg-blue-950/70 dark:text-blue-200 border-blue-200 dark:border-blue-800',
        icon: Bell,
      };
    case 'factory_news':
    default:
      return {
        label: lang === 'bn' ? 'ফ্যাক্টরি সংবাদ' : 'Factory News & Updates',
        badgeClass: 'bg-slate-100 text-slate-800 dark:bg-[#1E3258] dark:text-slate-200 border-slate-200 dark:border-[#263C66]',
        icon: Newspaper,
      };
  }
}

export function FactoryFeed({
  posts,
  workers,
  user,
  permissions,
  onCreatePost,
  onUpdatePost,
  onDeletePost,
  onLikePost,
  onCelebratePost,
}: FactoryFeedProps) {
  const { lang, t } = useLanguage();
  const isAdmin = user?.role === 'admin';

  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [filterDepartment, setFilterDepartment] = useState<string>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<FactoryFeedPost | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [likedPosts, setLikedPosts] = useState<Record<string, boolean>>({});
  const [celebratedPosts, setCelebratedPosts] = useState<Record<string, boolean>>({});

  // Form State
  const [category, setCategory] = useState<FeedPostCategory>('operator_spotlight');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [caption, setCaption] = useState('');
  const [workerName, setWorkerName] = useState('');
  const [workerDesignation, setWorkerDesignation] = useState('');
  const [workerPhotoUrl, setWorkerPhotoUrl] = useState('');
  const [badge, setBadge] = useState('');
  const [departmentTag, setDepartmentTag] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [eventDate, setEventDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const availableDepartments = useMemo(() => {
    const set = new Set<string>(FEED_DEPARTMENTS);
    for (const p of posts) {
      if (p.departmentTag) set.add(p.departmentTag);
    }
    return Array.from(set);
  }, [posts]);

  const filteredPosts = useMemo(() => {
    return posts
      .filter((p) => {
        if (filterCategory !== 'All' && p.category !== filterCategory) return false;
        if (filterDepartment !== 'All' && p.departmentTag !== filterDepartment) return false;
        return true;
      })
      .sort((a, b) => {
        const pinDiff = (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0);
        if (pinDiff !== 0) return pinDiff;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [posts, filterCategory, filterDepartment]);

  function openCreateModal() {
    setEditingPost(null);
    setCategory('operator_spotlight');
    setTitle('');
    setContent('');
    setPhotos([]);
    setCaption('');
    setWorkerName('');
    setWorkerDesignation('');
    setWorkerPhotoUrl('');
    setBadge('');
    setDepartmentTag('');
    setIsPinned(false);
    setEventDate('');
    setError(null);
    setModalOpen(true);
  }

  function openEditModal(post: FactoryFeedPost) {
    setEditingPost(post);
    setCategory(post.category);
    setTitle(post.title);
    setContent(post.content);
    const existingPhotos = post.photos?.length
      ? post.photos
      : post.photoUrl
      ? [post.photoUrl]
      : [];
    setPhotos(existingPhotos.slice(0, 4));
    setCaption(post.caption || '');
    setWorkerName(post.workerName || '');
    setWorkerDesignation(post.workerDesignation || '');
    setWorkerPhotoUrl(post.workerPhotoUrl || '');
    setBadge(post.badge || '');
    setDepartmentTag(post.departmentTag || '');
    setIsPinned(Boolean(post.isPinned));
    setEventDate(post.eventDate || '');
    setError(null);
    setModalOpen(true);
  }

  function handleSelectExistingWorker(workerId: string) {
    const w = workers.find((item) => item.id === workerId);
    if (!w) return;
    setWorkerName(w.fullName);
    setWorkerDesignation(w.designation);
    if (w.photoUrl) setWorkerPhotoUrl(w.photoUrl);
  }

  async function handleImagePick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 4 - photos.length);
    if (remainingSlots === 0) {
      setError('You can attach up to 4 photos per post.');
      return;
    }

    try {
      setError(null);
      const selected = files.slice(0, remainingSlots);
      const compressedList = await Promise.all(selected.map((file) => compressFeedImage(file)));
      setPhotos((prev) => [...prev, ...compressedList].slice(0, 4));
      if (files.length > remainingSlots) {
        setError('Maximum 4 photos per post; extra selected images were skipped.');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to process image.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setError('Title and description are required.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const isEditing = Boolean(editingPost);
      const optStr = (val: string) => (isEditing ? val.trim() : val.trim() || undefined);
      const cleanPhotos = photos.slice(0, 4);

      const payload = {
        category,
        title: title.trim(),
        content: content.trim(),
        photoUrl: cleanPhotos[0] ?? (isEditing ? '' : undefined),
        photos: isEditing ? cleanPhotos : cleanPhotos.length > 0 ? cleanPhotos : undefined,
        caption: optStr(caption),
        workerName: optStr(workerName),
        workerDesignation: optStr(workerDesignation),
        workerPhotoUrl: optStr(workerPhotoUrl),
        badge: optStr(badge),
        departmentTag: optStr(departmentTag),
        isPinned,
        eventDate: optStr(eventDate),
      };

      if (editingPost) {
        await onUpdatePost(editingPost.id, payload);
      } else {
        await onCreatePost(payload);
      }
      setModalOpen(false);
    } catch (err: any) {
      setError(err?.message || 'Failed to save feed post.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLike(post: FactoryFeedPost) {
    if (likedPosts[post.id]) return;
    setLikedPosts((prev) => ({ ...prev, [post.id]: true }));
    try {
      await onLikePost(post.id);
    } catch {
      // revert on failure
      setLikedPosts((prev) => ({ ...prev, [post.id]: false }));
    }
  }

  async function handleCelebrate(post: FactoryFeedPost) {
    if (!onCelebratePost || celebratedPosts[post.id]) return;
    setCelebratedPosts((prev) => ({ ...prev, [post.id]: true }));
    try {
      await onCelebratePost(post.id);
    } catch {
      setCelebratedPosts((prev) => ({ ...prev, [post.id]: false }));
    }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header & Create Post trigger */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#E6E0D4] dark:border-[#1E3258]">
        <div>
          <p className="text-xs font-medium text-[#9A7835] dark:text-[#E2C27A]">
            {lang === 'bn' ? 'ফেসবুকের মতো লাইভ ফিড ও স্বীকৃতি' : 'Live Community Feed & Recognition'}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0B162C] dark:text-slate-100 mt-0.5">
            {lang === 'bn' ? 'ফ্যাক্টরি ফিড ও কর্মী সম্মাননা' : 'Factory Feed & Operator Spotlight'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-300 mt-1">
            {lang === 'bn'
              ? 'আমাদের কর্মী, অপারেটরদের ভালো কাজ, অনুপ্রেরণা এবং কারখানার বিশেষ ঘোষণা'
              : 'Celebrating our sewing operators, factory milestones, and official executive announcements'}
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#DEC07D] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4 text-[#C9A45C] dark:text-[#0B162C]" />
            <span>{t('createPostBtn')}</span>
          </button>
        )}
      </div>

      {/* Categories & Department Filter Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { key: 'All', label: lang === 'bn' ? 'সকল পোস্ট' : 'All Updates' },
            { key: 'operator_spotlight', label: lang === 'bn' ? 'অপারেটর সম্মাননা' : 'Operator Spotlight' },
            { key: 'owner_update', label: lang === 'bn' ? 'মালিকপক্ষের বার্তা' : 'Owner Updates' },
            { key: 'milestone', label: lang === 'bn' ? 'উৎপাদন মাইলফলক' : 'Milestones' },
            { key: 'operational_notice', label: lang === 'bn' ? 'কাজের মূল্যায়ন' : 'Operational Notices' },
            { key: 'factory_news', label: lang === 'bn' ? 'সাধারণ সংবাদ' : 'Factory News' },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilterCategory(item.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors shrink-0 ${
                filterCategory === item.key
                  ? 'bg-[#0B162C] dark:bg-[#C9A45C] border-[#0B162C] dark:border-[#C9A45C] text-white dark:text-[#0B162C]'
                  : 'bg-white dark:bg-[#142341] border-slate-200 dark:border-[#263C66] text-slate-700 dark:text-slate-300 hover:border-[#B8924A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="Filter by Department or Production Line"
            value={filterDepartment}
            onChange={(e) => setFilterDepartment(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#263C66] rounded-lg bg-white dark:bg-[#142341] text-[#0B162C] dark:text-slate-200 focus:outline-none focus:border-[#0B162C] dark:focus:border-[#C9A45C]"
          >
            <option value="All">
              {lang === 'bn' ? 'সকল বিভাগ / লাইন' : 'All Departments / Lines'}
            </option>
            {availableDepartments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          {(filterCategory !== 'All' || filterDepartment !== 'All') && (
            <button
              type="button"
              onClick={() => {
                setFilterCategory('All');
                setFilterDepartment('All');
              }}
              className="px-2.5 py-1.5 text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A] hover:underline whitespace-nowrap"
            >
              {lang === 'bn' ? 'রিসেট' : 'Reset'}
            </button>
          )}
        </div>
      </div>

      {/* Feed Posts */}
      {filteredPosts.length === 0 ? (
        <div className="bg-white dark:bg-[#0F1B33] border border-[#E6E0D4] dark:border-[#1E3258] rounded-xl p-10 text-center space-y-3">
          <Newspaper className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
          <h3 className="text-base font-semibold text-[#0B162C] dark:text-slate-100">
            {lang === 'bn' ? 'কোনো পোস্ট পাওয়া যায়নি' : 'No Feed Posts Yet'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {isAdmin
              ? lang === 'bn'
                ? 'এডমিন প্যানেল থেকে "+" বাটনে ক্লিক করে অপারেটরদের কাজের ছবি ও গল্প ফেসবুকে পোস্টের মতো প্রকাশ করুন।'
                : 'Click "+ Create Post" above to post photos, stories, and celebrate our factory operators and milestones.'
              : lang === 'bn'
                ? 'শীঘ্রই কারখানার খবর ও ছবি এখানে প্রকাশিত হবে।'
                : 'Official news and operator recognitions will appear here.'}
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('createPostBtn')}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {filteredPosts.map((post) => {
            const meta = categoryMeta(post.category, lang);
            const isLiked = likedPosts[post.id];
            const isCelebrated = celebratedPosts[post.id];
            const displayLikes = post.likesCount + (isLiked ? 1 : 0);
            const displayCelebrations = (post.celebrationsCount ?? 0) + (isCelebrated ? 1 : 0);
            const postPhotos = post.photos?.length
              ? post.photos
              : post.photoUrl
              ? [post.photoUrl]
              : [];
            const dateStr = new Date(post.createdAt).toLocaleDateString(
              lang === 'bn' ? 'bn-BD' : 'en-US',
              {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              }
            );
            const eventDateLabel = post.eventDate
              ? new Date(`${post.eventDate}T00:00:00`).toLocaleDateString(
                  lang === 'bn' ? 'bn-BD' : 'en-US',
                  { year: 'numeric', month: 'short', day: 'numeric' }
                )
              : null;

            return (
              <article
                key={post.id}
                className={`bg-white dark:bg-[#0F1B33] rounded-2xl overflow-hidden shadow-xs space-y-4 border ${
                  post.isPinned
                    ? 'border-[#C9A45C] dark:border-[#C9A45C]/80 ring-1 ring-[#C9A45C]/25'
                    : 'border-[#E6E0D4] dark:border-[#1E3258]'
                }`}
              >
                {/* Pinned / Urgent Banner */}
                {post.isPinned && (
                  <div className="px-4 sm:px-5 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200/80 dark:border-amber-800/60 flex items-center justify-between gap-2 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                    <span className="inline-flex items-center gap-1.5 uppercase tracking-wider">
                      <Pin className="w-3.5 h-3.5 text-[#9A7835] dark:text-[#E2C27A]" />
                      <span>
                        {lang === 'bn' ? 'পিন করা / জরুরি নোটিশ' : 'PINNED / URGENT NOTICE'}
                      </span>
                    </span>
                    {post.departmentTag && (
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/80 dark:bg-[#0B1528] border border-amber-200 dark:border-amber-800">
                        {post.departmentTag}
                      </span>
                    )}
                  </div>
                )}

                {/* Author & Header Strip */}
                <div className="p-4 sm:p-5 flex items-start justify-between gap-3 pb-0">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-[#0B162C] dark:bg-[#1A2D54] border border-[#C9A45C]/40 text-[#C9A45C] flex items-center justify-center font-display font-bold text-sm shrink-0">
                      HF
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-[#0B162C] dark:text-slate-100">
                          {post.authorName || 'Halima Fashion Ltd.'}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          · {post.authorRole || 'Executive Management'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        <span className="text-[11px] text-slate-400 dark:text-slate-400">
                          {dateStr}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-md border ${meta.badgeClass}`}
                        >
                          <meta.icon className="w-3 h-3" />
                          <span>{meta.label}</span>
                        </span>
                        {post.departmentTag && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-md bg-slate-100 dark:bg-[#142341] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#263C66]">
                            <Factory className="w-3 h-3 text-[#9A7835] dark:text-[#E2C27A]" />
                            <span>{post.departmentTag}</span>
                          </span>
                        )}
                        {eventDateLabel && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded-md bg-[#FAF8F4] dark:bg-[#142341] text-[#9A7835] dark:text-[#E2C27A] border border-[#E6E0D4] dark:border-[#243963] font-mono tabular-nums">
                            <Calendar className="w-3 h-3" />
                            <span>
                              {lang === 'bn' ? 'তারিখ:' : 'Event:'} {eventDateLabel}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(post)}
                        aria-label="Edit post"
                        className="p-1.5 text-slate-400 hover:text-[#0B162C] dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-[#142341]"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {confirmDeleteId === post.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeletePost(post.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-1 text-[11px] font-semibold bg-red-600 text-white rounded hover:bg-red-700"
                          >
                            {t('deleteBtn')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-1.5 py-1 text-[11px] text-slate-500"
                          >
                            {t('cancelBtn')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(post.id)}
                          aria-label="Delete post"
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Headline & Post Text (Above Image) */}
                <div className="px-4 sm:px-5 space-y-2">
                  <h3 className="font-display text-lg sm:text-xl font-semibold text-[#0B162C] dark:text-slate-100">
                    {post.title}
                  </h3>
                  {post.badge && (
                    <span className="inline-block px-2.5 py-1 text-xs font-semibold bg-[#FAF8F4] dark:bg-[#142341] text-[#9A7835] dark:text-[#E2C27A] border border-[#E6E0D4] dark:border-[#243963] rounded-md">
                      ★ {post.badge}
                    </span>
                  )}
                </div>

                {/* Worker / Operator Spotlight Attachment Card */}
                {post.workerName && (
                  <div className="mx-4 sm:mx-5 p-3 rounded-xl bg-[#FAF8F4] dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#243963] flex items-center gap-3">
                    <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-100 dark:bg-[#0B162C] border border-[#E6E0D4] dark:border-[#263C66] shrink-0 flex items-center justify-center">
                      {post.workerPhotoUrl ? (
                        <img
                          src={post.workerPhotoUrl}
                          alt={post.workerName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <UserIcon className="w-6 h-6 text-slate-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A]">
                        {lang === 'bn' ? 'সম্মানিত কর্মী / অপারেটর:' : 'Recognized Personnel:'}
                      </p>
                      <p className="text-sm font-semibold text-[#0B162C] dark:text-slate-100 truncate">
                        {post.workerName}
                      </p>
                      {post.workerDesignation && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {post.workerDesignation}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Single or Multi-Photo Gallery (with Inspect Lightbox) */}
                {postPhotos.length === 1 && (
                  <div className="relative bg-slate-100 dark:bg-[#0B162C] border-y border-slate-100 dark:border-[#1E3258] overflow-hidden group/img">
                    <img
                      src={postPhotos[0]}
                      alt={post.title}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-[550px] object-cover sm:object-contain mx-auto"
                    />
                    <button
                      type="button"
                      onClick={() => setLightboxImage({ src: postPhotos[0], title: post.title })}
                      aria-label="Inspect image"
                      className="absolute top-3 right-3 p-2 bg-[#0B162C]/80 hover:bg-[#0B162C] text-white rounded-lg backdrop-blur-xs opacity-90 group-hover/img:opacity-100 transition-opacity"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                    {post.caption && (
                      <div className="p-2.5 bg-black/60 text-white text-xs backdrop-blur-xs text-center">
                        {post.caption}
                      </div>
                    )}
                  </div>
                )}

                {postPhotos.length > 1 && (
                  <div className="border-y border-slate-100 dark:border-[#1E3258] bg-slate-100 dark:bg-[#0B162C]">
                    <div className="grid grid-cols-2 gap-1">
                      {postPhotos.map((src, idx) => (
                        <div
                          key={`${post.id}-photo-${idx}`}
                          className={`relative overflow-hidden bg-slate-200 dark:bg-[#0B1528] group/img ${
                            postPhotos.length === 3 && idx === 0 ? 'col-span-2 h-72' : 'h-56 sm:h-64'
                          }`}
                        >
                          <img
                            src={src}
                            alt={`${post.title} (${idx + 1})`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxImage({
                                src,
                                title: `${post.title} (${idx + 1} / ${postPhotos.length})`,
                              })
                            }
                            aria-label={`Inspect photo ${idx + 1}`}
                            className="absolute top-2.5 right-2.5 p-2 bg-[#0B162C]/80 hover:bg-[#0B162C] text-white rounded-lg backdrop-blur-xs opacity-90 group-hover/img:opacity-100 transition-opacity"
                          >
                            <ZoomIn className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                    {post.caption && (
                      <div className="p-2.5 bg-black/65 text-white text-xs text-center">
                        {post.caption}
                      </div>
                    )}
                  </div>
                )}

                {/* Full Detailed Story Below Image */}
                <div className="px-4 sm:px-5 space-y-3">
                  <div className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                    {post.content}
                  </div>
                </div>

                {/* Facebook Interaction Footer (Like & Celebrate / Acknowledge) */}
                <div className="px-4 sm:px-5 py-3 border-t border-slate-100 dark:border-[#1E3258] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-3 text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-red-500 text-white">
                        <Heart className="w-3 h-3 fill-white" />
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100">
                        {displayLikes}
                      </span>
                      <span>{lang === 'bn' ? 'টি লাইক' : 'likes'}</span>
                    </div>

                    <span className="text-slate-300 dark:text-slate-600">·</span>

                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#C9A45C] text-[#0B162C]">
                        <PartyPopper className="w-3 h-3" />
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#0B162C] dark:text-slate-100">
                        {displayCelebrations}
                      </span>
                      <span>{lang === 'bn' ? 'টি উদযাপন ও স্বীকৃতি' : 'celebrations'}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleLike(post)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                        isLiked
                          ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-600 dark:text-red-400'
                          : 'bg-white dark:bg-[#142341] border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-200 hover:border-red-300'
                      }`}
                    >
                      <Heart
                        className={`w-4 h-4 ${isLiked ? 'fill-red-600 text-red-600' : 'text-slate-400'}`}
                      />
                      <span>{isLiked ? (lang === 'bn' ? 'লাইক করা হয়েছে' : 'Liked') : (lang === 'bn' ? 'লাইক' : 'Like')}</span>
                    </button>

                    {onCelebratePost && (
                      <button
                        type="button"
                        onClick={() => void handleCelebrate(post)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                          isCelebrated
                            ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                            : 'bg-white dark:bg-[#142341] border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-200 hover:border-[#C9A45C]'
                        }`}
                      >
                        <PartyPopper
                          className={`w-4 h-4 ${isCelebrated ? 'text-[#9A7835] dark:text-[#E2C27A]' : 'text-slate-400'}`}
                        />
                        <span>
                          {isCelebrated
                            ? lang === 'bn'
                              ? 'স্বীকৃতি দেওয়া হয়েছে'
                              : 'Celebrated'
                            : lang === 'bn'
                            ? 'উদযাপন / স্বীকৃতি'
                            : 'Celebrate / Acknowledge'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox Modal */}
      <ModalShell
        open={Boolean(lightboxImage)}
        onClose={() => setLightboxImage(null)}
        subtitle="Halima Fashion Ltd. · High-Resolution Photo"
        title={lightboxImage?.title ?? 'Photo Preview'}
        maxWidthClass="max-w-4xl"
      >
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 bg-slate-900 flex items-center justify-center">
          {lightboxImage && (
            <img
              src={lightboxImage.src}
              alt={lightboxImage.title}
              referrerPolicy="no-referrer"
              className="max-h-[75vh] max-w-full object-contain rounded"
            />
          )}
        </div>
      </ModalShell>

      {/* Create / Edit Post Modal (Admin Only) */}
      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        subtitle="Halima Fashion Ltd. · Facebook-Style Feed Creator"
        title={editingPost ? 'Edit Factory Post' : 'Create Facebook-Style Post'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Post Category / Type *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as FeedPostCategory)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                >
                  <option value="operator_spotlight">Worker / Operator Spotlight (অপারেটর সম্মাননা)</option>
                  <option value="owner_update">Executive / Owner Update (মালিকপক্ষের বার্তা)</option>
                  <option value="milestone">Production Milestone (উৎপাদন রেকর্ড)</option>
                  <option value="operational_notice">Operational Notice / Appraisal (কাজের মূল্যায়ন)</option>
                  <option value="factory_news">Factory News (সাধারণ সংবাদ)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Special Badge (Optional)
                </label>
                <input
                  type="text"
                  value={badge}
                  onChange={(e) => setBadge(e.target.value)}
                  placeholder="e.g. Star Operator, Line A Record, Safety Award"
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
            </div>

            {/* Department / Production Line Tag & Event Date + Pin Toggle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Department / Line (Optional)
                </label>
                <select
                  value={departmentTag}
                  onChange={(e) => setDepartmentTag(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                >
                  <option value="">-- General / Not Specified --</option>
                  {FEED_DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                  {departmentTag &&
                    !(FEED_DEPARTMENTS as readonly string[]).includes(departmentTag) && (
                      <option value={departmentTag}>{departmentTag}</option>
                    )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Event / Achievement Date (Optional)
                </label>
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 cursor-pointer">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="mt-0.5 rounded border-amber-400 text-[#0B162C] focus:ring-[#C9A45C]"
              />
              <div>
                <span className="block text-xs font-semibold text-[#0B162C] dark:text-amber-200">
                  Pin Post to Top / Mark as Urgent Notice
                </span>
                <span className="block text-[11px] text-slate-600 dark:text-slate-300">
                  Pinned posts always stay at the top of the Factory Feed with a PINNED / URGENT badge.
                </span>
              </div>
            </label>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Post Headline / Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. অসাধারণ দক্ষতার জন্য অপারেটর মোসাঃ রোকসানা খাতুনকে অভিনন্দন!"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
              />
            </div>

            {/* Operator Spotlight Attachment Fields */}
            {category === 'operator_spotlight' && (
              <div className="p-3.5 rounded-xl bg-[#FAF8F4] dark:bg-[#142341] border border-[#E6E0D4] dark:border-[#243963] space-y-3">
                <p className="text-xs font-semibold text-[#9A7835] dark:text-[#E2C27A]">
                  Link Factory Worker / Operator
                </p>
                {workers.length > 0 && (
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1">
                      Quick Select From Registered Workers:
                    </label>
                    <select
                      onChange={(e) => handleSelectExistingWorker(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                    >
                      <option value="">-- Choose Worker --</option>
                      {workers.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.fullName} ({w.designation} · {w.employeeId})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Worker Name
                    </label>
                    <input
                      type="text"
                      value={workerName}
                      onChange={(e) => setWorkerName(e.target.value)}
                      placeholder="e.g. মোসাঃ রোকসানা খাতুন"
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Worker Designation
                    </label>
                    <input
                      type="text"
                      value={workerDesignation}
                      onChange={(e) => setWorkerDesignation(e.target.value)}
                      placeholder="e.g. Senior Sewing Operator (Line A-02)"
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Multi-Photo Upload (Up to 4 Photos) */}
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-[#1E3258]">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Post Photos (1 to 4 Photos Supported)
                </label>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {photos.length} / 4 photos
                </span>
              </div>

              {photos.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {photos.map((src, idx) => (
                    <div
                      key={`upload-preview-${idx}`}
                      className="relative h-24 rounded-lg overflow-hidden bg-slate-100 dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66]"
                    >
                      <img
                        src={src}
                        alt={`Upload preview ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPhotos((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                        }
                        aria-label={`Remove photo ${idx + 1}`}
                        className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white hover:bg-red-600 transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                {photos.length < 4 && (
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-white dark:bg-[#142341] border border-slate-200 dark:border-[#263C66] text-[#0B162C] dark:text-slate-100 rounded-lg hover:border-[#B8924A] cursor-pointer">
                    <ImagePlus className="w-4 h-4 text-[#9A7835] dark:text-[#E2C27A]" />
                    <span>
                      {photos.length === 0 ? 'Upload Photo(s)' : 'Add Another Photo'}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={handleImagePick}
                    />
                  </label>
                )}
                {photos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPhotos([])}
                    className="text-[11px] text-red-600 dark:text-red-400 hover:underline"
                  >
                    Remove all photos
                  </button>
                )}
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  JPG/PNG/WebP, automatically compressed for fast MongoDB storage.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Photo Caption (Optional)
              </label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Short caption to display on the photo overlay"
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Story / Detailed Description *
              </label>
              <textarea
                required
                rows={5}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write the full story, what happened, who performed well, recognition words, or operational appraisal..."
                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-[#263C66] bg-white dark:bg-[#0B1528] text-[#0B162C] dark:text-slate-100 rounded-lg"
              />
            </div>
          </div>

          <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-[#FAF8F4] dark:bg-[#142341] border-t border-[#E6E0D4] dark:border-[#1E3258] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-[#263C66] rounded-lg"
            >
              {t('cancelBtn')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-xs font-semibold bg-[#0B162C] dark:bg-[#C9A45C] text-white dark:text-[#0B162C] rounded-lg hover:bg-[#132240] dark:hover:bg-[#DEC07D] disabled:opacity-60"
            >
              {submitting ? 'Publishing...' : editingPost ? 'Save Changes' : 'Publish Post'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
