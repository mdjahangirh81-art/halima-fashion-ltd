import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  FileText,
  ImagePlus,
  Loader2,
  MessageCircle,
  Package,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  GARMENT_ORDER_CATEGORIES,
  type BuyerInquiry,
} from '../types/factory';
import { useLanguage } from '../lib/i18n';
import { ModalShell } from './ModalShell';
import { api } from '../lib/api';

interface BuyerOrderModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitted?: (inquiryNumber: string) => void;
}

async function compressBuyerSampleImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid JPG, PNG, or WebP image file.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Sample photo must be under 12 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format.'));
      img.onload = () => {
        const maxDim = 1280;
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

export function BuyerOrderModal({ open, onClose, onSubmitted }: BuyerOrderModalProps) {
  const { lang, t } = useLanguage();
  const isBn = lang === 'bn';

  const [category, setCategory] = useState<string>(GARMENT_ORDER_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [country, setCountry] = useState('Bangladesh');
  const [quantityPcs, setQuantityPcs] = useState<number | ''>(500);
  const [targetPrice, setTargetPrice] = useState('');
  const [fabricSpecs, setFabricSpecs] = useState('');
  const [qualityRequirements, setQualityRequirements] = useState('');
  const [deliveryTimelineDays, setDeliveryTimelineDays] = useState<number | ''>(30);
  const [samplePhotoUrl, setSamplePhotoUrl] = useState('');
  const [buyerBio, setBuyerBio] = useState('');
  const [productionInstructions, setProductionInstructions] = useState('');

  const [loading, setLoading] = useState(false);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Success result
  const [submittedInquiry, setSubmittedInquiry] = useState<{
    inquiryNumber: string;
    buyerName: string;
    companyName: string;
    garmentCategory: string;
    quantityPcs: number;
  } | null>(null);

  const resetForm = () => {
    setCategory(GARMENT_ORDER_CATEGORIES[0]);
    setCustomCategory('');
    setBuyerName('');
    setCompanyName('');
    setEmail('');
    setPhone('');
    setWhatsapp('');
    setCountry('Bangladesh');
    setQuantityPcs(500);
    setTargetPrice('');
    setFabricSpecs('');
    setQualityRequirements('');
    setDeliveryTimelineDays(30);
    setSamplePhotoUrl('');
    setBuyerBio('');
    setProductionInstructions('');
    setError(null);
    setSubmittedInquiry(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setPhotoLoading(true);
      setError(null);
      const compressed = await compressBuyerSampleImage(file);
      setSamplePhotoUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process sample photo');
    } finally {
      setPhotoLoading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!buyerName.trim() || !companyName.trim() || !phone.trim() || !email.trim()) {
      setError(isBn ? 'দয়া করে নাম, কোম্পানি, ইমেইল ও ফোন নম্বর পূরণ করুন।' : 'Please fill Buyer Name, Company, Email and Phone Number.');
      return;
    }

    const qty = Number(quantityPcs);
    if (!qty || qty <= 0) {
      setError(isBn ? 'সঠিক অর্ডারের পরিমাণ (পিস) উল্লেখ করুন।' : 'Please enter a valid order quantity (pcs).');
      return;
    }

    const finalCategory =
      category.startsWith('Other') && customCategory.trim()
        ? customCategory.trim()
        : category;

    try {
      setLoading(true);
      setError(null);

      const payload: Omit<BuyerInquiry, 'id' | 'createdAt' | 'updatedAt' | 'inquiryNumber' | 'status'> = {
        buyerName: buyerName.trim(),
        companyName: companyName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || phone.trim(),
        country: country.trim() || 'Bangladesh',
        garmentCategory: finalCategory,
        quantityPcs: qty,
        targetPrice: targetPrice.trim() || undefined,
        fabricSpecs: fabricSpecs.trim() || undefined,
        qualityRequirements: qualityRequirements.trim() || undefined,
        deliveryTimelineDays: deliveryTimelineDays ? Number(deliveryTimelineDays) : undefined,
        samplePhotoUrl: samplePhotoUrl || undefined,
        buyerBio: buyerBio.trim() || undefined,
        productionInstructions: productionInstructions.trim() || undefined,
      };

      const res = await api.submitBuyerInquiry(payload);
      if (res.ok) {
        setSubmittedInquiry({
          inquiryNumber: res.inquiryNumber,
          buyerName: buyerName.trim(),
          companyName: companyName.trim(),
          garmentCategory: finalCategory,
          quantityPcs: qty,
        });
        if (onSubmitted) {
          onSubmitted(res.inquiryNumber);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit buyer order inquiry.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={handleClose}
      title={isBn ? 'বায়ার অর্ডার ও স্যাম্পল অনুসন্ধান' : 'Buyer Order & Sample Inquiry'}
      subtitle="Halima Fashion Ltd. · BISIC, Konabari, Gazipur"
      maxWidthClass="max-w-3xl"
    >
      {submittedInquiry ? (
        // Submission Success View
        <div className="p-6 sm:p-8 flex flex-col items-center text-center space-y-4 overflow-y-auto">
          <div className="w-16 h-16 rounded-full bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-10 h-10" />
          </div>

          <div className="space-y-1">
            <span className="inline-block px-3 py-1 bg-amber-500/15 border border-[#C9A45C]/40 text-[#0B162C] dark:text-[#EBDDC0] font-mono font-bold text-sm tracking-wider rounded-md">
              Ref: {submittedInquiry.inquiryNumber}
            </span>
            <h4 className="text-xl font-bold text-slate-900 dark:text-white pt-2">
              {isBn ? 'অর্ডার অনুসন্ধান সফলভাবে জমা হয়েছে!' : 'Inquiry Submitted Successfully!'}
            </h4>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-lg">
              {isBn
                ? 'আপনার দেওয়া অর্ডার বিবরণ ও স্যাম্পল সরাসরি হালিমা ফ্যাশন লিঃ এর অ্যাডমিন ও ম্যানেজমেন্টের কাছে প্রেরিত হয়েছে। আমাদের টিম খুব দ্রুত আপনার সাথে যোগাযোগ করবে।'
                : 'Your garment specifications and sample have been transmitted securely to Halima Fashion Ltd. Factory Administration. Our merchandiser will contact you promptly.'}
            </p>
          </div>

          <div className="w-full max-w-md bg-slate-50 dark:bg-[#0B162C]/70 border border-slate-200 dark:border-slate-700/60 rounded-lg p-4 text-left text-xs sm:text-sm space-y-2">
            <div className="flex justify-between border-b border-slate-200 dark:border-slate-800 pb-1.5">
              <span className="text-slate-500 dark:text-slate-400">{isBn ? 'বায়ার / কোম্পানি:' : 'Buyer / Company:'}</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {submittedInquiry.buyerName} ({submittedInquiry.companyName})
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-200 dark:border-slate-800 pb-1.5">
              <span className="text-slate-500 dark:text-slate-400">{isBn ? 'গার্মেন্টস ক্যাটাগরি:' : 'Category:'}</span>
              <span className="font-semibold text-[#0B162C] dark:text-[#C9A45C]">
                {submittedInquiry.garmentCategory}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">{isBn ? 'অর্ডার সংখ্যা:' : 'Order Qty:'}</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {submittedInquiry.quantityPcs.toLocaleString()} pcs
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-4 w-full max-w-md">
            <a
              href={`https://wa.me/8801334291387?text=${encodeURIComponent(
                `Hello Halima Fashion Ltd., I submitted order inquiry #${submittedInquiry.inquiryNumber} for ${submittedInquiry.garmentCategory} (${submittedInquiry.quantityPcs} pcs). Buyer: ${submittedInquiry.buyerName} (${submittedInquiry.companyName}).`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-sm transition-colors shadow-sm"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{isBn ? 'ম্যানেজারকে হোয়াটসঅ্যাপে জানান' : 'Chat on WhatsApp'}</span>
            </a>
            <button
              type="button"
              onClick={handleClose}
              className="inline-flex items-center justify-center px-4 py-2.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 rounded-lg font-semibold text-sm transition-colors"
            >
              {t('closeBtn')}
            </button>
          </div>
        </div>
      ) : (
        // Submission Form
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Scrollable Form Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {/* Confidentiality Notice */}
            <div className="p-3 bg-amber-500/10 border border-[#C9A45C]/35 rounded-lg flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#C9A45C] shrink-0 mt-0.5" />
              <div className="text-xs text-slate-700 dark:text-slate-200">
                <p className="font-semibold text-slate-900 dark:text-white">
                  {isBn ? '🔒 ১০০% গোপনীয় ও সরাসরি অ্যাডমিন এক্সেস' : '🔒 100% Confidential Factory Direct Access'}
                </p>
                <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                  {isBn
                    ? 'আপনার অর্ডার রেট, স্যাম্পল ও টেকপ্যাক সম্পূর্ণ গোপনীয় থাকবে। এগুলো শুধুমাত্র ফ্যাক্টরি অ্যাডমিন ও অনুমোদিত মার্চেন্ডাইজার দেখতে পারবেন।'
                    : 'Your sample tech-pack, target price, and brand contacts are transmitted strictly to factory Owner/Admin with zero public exposure.'}
                </p>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs sm:text-sm">
                {error}
              </div>
            )}

            {/* Section 1: Garment Category & Quantity */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#C9A45C] flex items-center gap-1.5">
                <Package className="w-4 h-4" />
                {isBn ? '১. পোশাকের ধরন ও অর্ডারের পরিমাণ' : '1. Garment Category & Order Details'}
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'পোশাকের ক্যাটাগরি' : 'Garment Category'} *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                  >
                    {GARMENT_ORDER_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                {category.startsWith('Other') && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {isBn ? 'কাস্টম পোশাকের নাম' : 'Custom Garment Name'} *
                    </label>
                    <input
                      type="text"
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      placeholder="e.g. Tank Top, Apron, Hospital Uniform"
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'অর্ডারের পরিমাণ (পিস)' : 'Order Quantity (Pcs)'} *
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={quantityPcs}
                    onChange={(e) => setQuantityPcs(e.target.value === '' ? '' : Math.max(1, parseInt(e.target.value, 10)))}
                    placeholder="e.g. 500, 1000, 10000"
                    required
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'টার্গেট রেট / প্রতি পিস দর' : 'Target Price / Budget Per Pc'}
                  </label>
                  <input
                    type="text"
                    value={targetPrice}
                    onChange={(e) => setTargetPrice(e.target.value)}
                    placeholder="e.g. $3.50/pc or 380 BDT"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'ডেলিভারি সময়সীমা (দিন)' : 'Delivery Timeline (Days)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={deliveryTimelineDays}
                    onChange={(e) => setDeliveryTimelineDays(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                    placeholder="e.g. 30, 45, 60"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Buyer & Company Information */}
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#C9A45C] flex items-center gap-1.5">
                <FileText className="w-4 h-4" />
                {isBn ? '২. বায়ার ও কোম্পানির যোগাযোগের তথ্য' : '2. Buyer & Company Contacts'}
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'বায়ার / ক্লায়েন্টের পূর্ণ নাম' : 'Buyer / Contact Name'} *
                  </label>
                  <input
                    type="text"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="e.g. Michael Schmidt / Mr. Hasan"
                    required
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'কোম্পানি / ব্র্যান্ডের নাম' : 'Company / Brand Name'} *
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. Nordic Apparel Ltd. / Dhaka Retail"
                    required
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'ইমেইল অ্যাড্রেস' : 'Email Address'} *
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="buyer@brand.com"
                    required
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'মোবাইল / হোয়াটসঅ্যাপ নম্বর' : 'Phone / WhatsApp Number'} *
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. +880 1711-000000 / +49 170 123456"
                    required
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'দেশ / কান্ট্রি' : 'Country'}
                  </label>
                  <input
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="e.g. Bangladesh, Germany, United States, UK"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'বায়ার / ব্র্যান্ড সম্পর্কে পরিচিতি (Bio-Data)' : 'Buyer / Brand Bio & Profile'}
                  </label>
                  <input
                    type="text"
                    value={buyerBio}
                    onChange={(e) => setBuyerBio(e.target.value)}
                    placeholder="e.g. European casual-wear retailer with 40 stores"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Technical Specs & Sample Upload */}
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#C9A45C] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                {isBn ? '৩. ফেব্রিক্স বিবরণ ও স্যাম্পল / টেক-প্যাক আপলোড' : '3. Fabric Specs & Sample / Tech-Pack'}
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'ফেব্রিক্স স্পেসিফিকেশন' : 'Fabric Specifications'}
                  </label>
                  <textarea
                    rows={2}
                    value={fabricSpecs}
                    onChange={(e) => setFabricSpecs(e.target.value)}
                    placeholder="e.g. 100% Combed Cotton, 180 GSM Single Jersey, Bio-polish"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'কোয়ালিটি মানদণ্ড ও রিকোয়ারমেন্ট' : 'Quality Standards & Compliance'}
                  </label>
                  <textarea
                    rows={2}
                    value={qualityRequirements}
                    onChange={(e) => setQualityRequirements(e.target.value)}
                    placeholder="e.g. AQL 1.5, OEKO-TEX Standard 100, Pre-shrunk 4-5% max"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {isBn ? 'প্রোডাকশন নির্দেশনা / সাইজ / প্রিন্ট নোট' : 'Production Instructions / Notes'}
                </label>
                <textarea
                  rows={2}
                  value={productionInstructions}
                  onChange={(e) => setProductionInstructions(e.target.value)}
                  placeholder="e.g. Screen print on chest, woven neck label, polybag per piece, export carton packaging"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B162C] border border-slate-300 dark:border-[#243963] rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#C9A45C]"
                />
              </div>

              {/* Sample Photo Upload Box */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {isBn ? 'স্যাম্পল ছবি বা টেক-প্যাক আপলোড' : 'Sample Photo or Tech-Pack Image'}
                </label>
                {samplePhotoUrl ? (
                  <div className="relative inline-block border border-[#C9A45C]/40 rounded-lg p-2 bg-slate-50 dark:bg-[#0B162C]">
                    <img
                      src={samplePhotoUrl}
                      alt="Sample Preview"
                      className="max-h-48 rounded object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setSamplePhotoUrl('')}
                      className="absolute top-3 right-3 p-1.5 bg-rose-600 text-white rounded-md hover:bg-rose-700 shadow"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-slate-300 dark:border-[#243963] hover:border-[#C9A45C] rounded-lg cursor-pointer bg-slate-50 dark:bg-[#0B162C]/50 transition-colors">
                    {photoLoading ? (
                      <Loader2 className="w-6 h-6 animate-spin text-[#C9A45C]" />
                    ) : (
                      <>
                        <ImagePlus className="w-6 h-6 text-slate-400 mb-1" />
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          {isBn ? 'স্যাম্পল বা টেক-প্যাক ছবি সিলেক্ট করুন (JPG/PNG)' : 'Select Sample or Tech-Pack Image (JPG/PNG)'}
                        </span>
                        <span className="text-[10px] text-slate-500 mt-0.5">
                          {isBn ? 'স্বয়ংক্রিয়ভাবে কম্প্রেস হয়ে দ্রুত আপলোড হবে' : 'Automatically compressed for high-speed upload'}
                        </span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      disabled={photoLoading}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Sticky Bottom Action Bar */}
          <div className="shrink-0 px-4 sm:px-6 py-3 bg-slate-100 dark:bg-[#0B162C] border-t border-slate-200 dark:border-[#243963] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              {t('cancelBtn')}
            </button>
            <button
              type="submit"
              disabled={loading || photoLoading}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-bold bg-[#C9A45C] hover:bg-[#B38F46] text-[#060D1A] rounded-lg transition-colors shadow-md disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isBn ? 'জমা হচ্ছে...' : 'Submitting...'}</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>{isBn ? 'অর্ডার অনুসন্ধান জমা দিন' : 'Submit Order Inquiry'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}
