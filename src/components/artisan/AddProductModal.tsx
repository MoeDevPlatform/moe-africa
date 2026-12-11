import { FALLBACK_IMAGE } from "@/lib/imageFallback";
import { useState, useEffect } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ImagePlus, X, Loader2, AlertCircle } from "lucide-react";
import { artisanService } from "@/lib/apiServices";
import { Product } from "@/data/mockData";
import { toast } from "sonner";
import { PRODUCT_CATEGORIES, toCategoryValue } from "@/lib/categories";
import ProductVariationsEditor from "@/components/artisan/ProductVariationsEditor";
import type { ProductVariationTypeDef } from "@/lib/productVariations";
import ProductSizingEditor from "@/components/products/ProductSizingEditor";
import {
  getProductTypeOption,
  productTypesForCategory,
  validateSizeProfiles,
  type ProductSizeProfile,
  toEditableSizeProfiles,
} from "@/lib/productSizing";
import DesignedForField from "@/components/products/DesignedForField";
import {
  requiresProductAudience,
  type ProductAudience,
} from "@/lib/productAudience";
import { DELIVERY_DAYS, deliveryDaysNumber, deliveryDaysValue } from "@/lib/deliveryDays";

interface AddProductModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onProductAdded: () => void;
  /** When provided, the modal opens in edit mode and PATCHes this product on submit. */
  editProduct?: Product | null;
}

const LEGACY_CATEGORY_LABELS: Record<string, string> = {
  canvas: "Canvas & Painting (legacy)",
  crafts: "Art & Crafts (legacy)",
  accessories: "Accessories (legacy)",
  furniture: "Furniture (legacy)",
  art: "Art (legacy)",
};

const STYLE_SUGGESTIONS = [
  "Modern", "Traditional", "Afrocentric", "Luxury", "Premium", "Casual",
  "Formal", "Elegant", "Handmade", "Custom Fit", "Wedding", "Corporate",
];

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
// Backend (local filesystem storage) caps uploads at 2MB.
const MAX_SIZE = 2 * 1024 * 1024; // 2MB
const MAX_IMAGES = 5;
const MIN_PRICE = 100;
const MAX_PRICE = 10_000_000;

type ProductFieldErrors = {
  name?: string;
  description?: string;
  category?: string;
  priceMin?: string;
  priceMax?: string;
  estimatedDelivery?: string;
  designedFor?: string;
  sizeProfiles?: string;
  productType?: string;
  fulfillmentType?: string;
};

interface UploadedImage {
  url: string;
  name: string;
  previewUrl: string;
}

const AddProductModal = ({ open, onOpenChange, onProductAdded, editProduct }: AddProductModalProps) => {
  // Canonical snake_case values for API — never send display labels.
  const canonicalCategories = PRODUCT_CATEGORIES.map((c) => ({ value: c.value, label: c.label }));
  const isEdit = !!editProduct;
  const revisionPending = isEdit && editProduct?.revisionStatus === "pending";
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    category: "",
    priceMin: "",
    priceMax: "",
    materials: "",
    estimatedDelivery: "",
    tags: [] as string[],
    stockCount: "",
    designedFor: [] as ProductAudience[],
  });
  const [tagInput, setTagInput] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<ProductFieldErrors>({});
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [imageError, setImageError] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [variationTypes, setVariationTypes] = useState<ProductVariationTypeDef[]>([]);
  const [sizeProfiles, setSizeProfiles] = useState<ProductSizeProfile[]>([]);
  const [productType, setProductType] = useState("");
  const [fulfillmentType, setFulfillmentType] = useState<"" | "ready_made" | "made_to_order">("");

  // Hydrate form when opening in edit mode (or reset when switching back to add).
  useEffect(() => {
    if (!open) return;
    if (editProduct) {
      setForm({
        name: editProduct.name ?? "",
        description: editProduct.description ?? "",
        category: toCategoryValue(editProduct.category ?? ""),
        priceMin:
          editProduct.priceRange?.min && editProduct.priceRange.min > 0
            ? String(editProduct.priceRange.min)
            : "",
        priceMax:
          editProduct.priceRange?.max && editProduct.priceRange.max > 0
            ? String(editProduct.priceRange.max)
            : "",
        materials: (editProduct as unknown as { materials?: string }).materials ?? "",
        estimatedDelivery:
          typeof editProduct.estimatedDelivery === "string" && editProduct.estimatedDelivery
            ? editProduct.estimatedDelivery
            : (editProduct as unknown as { estimatedDeliveryDays?: number }).estimatedDeliveryDays
              ? `${(editProduct as unknown as { estimatedDeliveryDays?: number }).estimatedDeliveryDays} days`
              : "",
        tags: Array.isArray(editProduct.tags) ? editProduct.tags : [],
        stockCount:
          typeof editProduct.stockCount === "number"
            ? String(editProduct.stockCount)
            : "",
        designedFor: Array.isArray(editProduct.designedFor)
          ? editProduct.designedFor
          : [],
      });
      setProductType(editProduct.productType ?? editProduct.sizeProfiles?.[0]?.productType ?? "");
      setFulfillmentType(editProduct.fulfillmentType ?? "");
      setImages(
        (editProduct.images ?? []).map((url) => ({ url, name: url, previewUrl: url })),
      );
      setVariationTypes(
        Array.isArray(editProduct.variationTypes) ? editProduct.variationTypes : [],
      );
      setSizeProfiles(Array.isArray(editProduct.sizeProfiles) ? editProduct.sizeProfiles : []);
    } else {
      setForm({
        name: "",
        description: "",
        category: "",
        priceMin: "",
        priceMax: "",
        materials: "",
        estimatedDelivery: "",
        tags: [],
        stockCount: "",
        designedFor: [],
      });
      setImages([]);
      setVariationTypes([]);
      setSizeProfiles([]);
      setProductType("");
      setFulfillmentType("");
    }
    setSubmitError("");
    setFieldErrors({});
    setImageError("");
  }, [open, editProduct]);

  const updateForm = (field: string, value: string | string[]) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "category" && typeof value === "string" && value !== prev.category) {
        // Category change invalidates prior product-type measurement templates.
        setSizeProfiles([]);
      }
      return next;
    });
    const errorKey = field as keyof ProductFieldErrors;
    if (["name", "description", "category", "priceMin", "priceMax", "estimatedDelivery"].includes(field)) {
      clearFieldError(errorKey);
    }
  };

  const clearFieldError = (field: keyof ProductFieldErrors) =>
    setFieldErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));

  const focusFirstInvalid = (errors: ProductFieldErrors) => {
    const selectors: Record<keyof ProductFieldErrors, string> = {
      name: "#product-name",
      description: "#product-desc",
      category: "#product-category",
      productType: "[data-product-type-picker] button",
      fulfillmentType: "[data-testid='fulfillment-type-select']",
      designedFor: "[data-testid='designed-for-field'] input, [data-testid='designed-for-field'] button",
      sizeProfiles: "[data-testid='product-sizing-editor'] input, [data-testid='product-sizing-editor'] button",
      priceMin: "#priceMin",
      priceMax: "#priceMax",
      estimatedDelivery: "#delivery",
    };
    const key = (Object.keys(errors) as Array<keyof ProductFieldErrors>)[0];
    if (!key) return;
    const element = document.querySelector<HTMLElement>(selectors[key]);
    if (!element) return;
    element.scrollIntoView({ behavior: "smooth", block: "center" });
    if (key !== "sizeProfiles") element.focus({ preventScroll: true });
  };

  const addTag = (tag: string) => {
    const t = tag.trim();
    if (t && !form.tags.includes(t)) {
      updateForm("tags", [...form.tags, t]);
    }
    setTagInput("");
  };

  const removeTag = (tag: string) =>
    updateForm("tags", form.tags.filter((t) => t !== tag));

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImageError("");
    const files = Array.from(e.target.files ?? []);
    e.target.value = ""; // allow re-pick of same file

    if (!files.length) return;
    const remaining = MAX_IMAGES - images.length;
    if (remaining <= 0) {
      setImageError(`You can upload up to ${MAX_IMAGES} images.`);
      return;
    }
    const toProcess = files.slice(0, remaining);

    setIsUploading(true);
    for (const file of toProcess) {
      if (!ACCEPTED_TYPES.includes(file.type)) {
        setImageError(`"${file.name}" is not a supported format (JPEG, PNG, WebP).`);
        continue;
      }
      if (file.size > MAX_SIZE) {
        setImageError(`"${file.name}" exceeds the 2MB limit.`);
        continue;
      }
      try {
        const { url } = await artisanService.uploadProductImage(file);
        setImages((prev) => [
          ...prev,
          { url, name: file.name, previewUrl: URL.createObjectURL(file) },
        ]);
      } catch (err) {
        // Graceful 404/backend-not-ready fallback — surface inline, do not silently fail.
        const msg = err instanceof Error && err.message
          ? `Image upload is temporarily unavailable — the server is not ready yet. (${file.name})`
          : "Image upload is temporarily unavailable — the server is not ready yet.";
        setImageError(msg);
        break;
      }
    }
    setIsUploading(false);
  };

  const removeImage = (idx: number) => {
    setImages((prev) => {
      const copy = [...prev];
      const [removed] = copy.splice(idx, 1);
      if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
      return copy;
    });
  };

  const collectFieldErrors = (): ProductFieldErrors => {
    const errors: ProductFieldErrors = {};
    if (!form.name.trim()) errors.name = "Product name is required.";
    if (!form.description.trim()) errors.description = "Description is required.";
    if (!form.category) errors.category = "Please select a category.";
    if (productTypesForCategory(form.category).length > 0 && !productType) {
      errors.productType = "Choose what you are selling.";
    }
    if (!fulfillmentType) {
      errors.fulfillmentType = "Choose whether this product is ready-made or made to order.";
    }
    if (requiresProductAudience(form.category) && form.designedFor.length === 0) {
      errors.designedFor = "Select at least one audience for clothing or footwear.";
    }
    const sizingError = validateSizeProfiles(form.category, form.designedFor, sizeProfiles);
    if (sizingError) errors.sizeProfiles = sizingError;

    const min = Number(form.priceMin);
    const max = Number(form.priceMax);
    if (form.priceMin === "" || Number.isNaN(min)) {
      errors.priceMin = "Minimum price is required.";
    } else if (min < MIN_PRICE) {
      errors.priceMin = `Minimum price must be at least ₦${MIN_PRICE.toLocaleString()}.`;
    }
    if (form.priceMax === "" || Number.isNaN(max)) {
      errors.priceMax = "Maximum price is required.";
    } else if (max > MAX_PRICE) {
      errors.priceMax = `Maximum price must be at most ₦${MAX_PRICE.toLocaleString()}.`;
    }
    if (
      !errors.priceMin &&
      !errors.priceMax &&
      !Number.isNaN(min) &&
      !Number.isNaN(max) &&
      max < min
    ) {
      errors.priceMax = "Maximum price must be greater than or equal to minimum price.";
    }

    if (!form.estimatedDelivery.trim()) {
      errors.estimatedDelivery = "Estimated delivery is required";
    } else if (form.estimatedDelivery.length > 50) {
      errors.estimatedDelivery = "Estimated delivery must be 50 characters or fewer.";
    }
    return errors;
  };

  const handleSubmit = async () => {
    setSubmitError("");
    const errors = collectFieldErrors();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      requestAnimationFrame(() => focusFirstInvalid(errors));
      return;
    }
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        description: form.description.trim(),
        category: toCategoryValue(form.category),
        designedFor: form.designedFor,
        productType: productType || undefined,
        fulfillmentType,
        currency: "NGN",
        priceMin: Number(form.priceMin),
        priceMax: Number(form.priceMax),
        materials: form.materials.trim() || undefined,
        estimatedDelivery: form.estimatedDelivery.trim(),
        ...(deliveryDaysNumber(form.estimatedDelivery) ? { estimatedDeliveryDays: deliveryDaysNumber(form.estimatedDelivery) } : {}),
        tags: form.tags.length > 0 ? form.tags.join(",") : undefined,
        ...(form.stockCount.trim() !== ""
          ? { stockCount: Number(form.stockCount) }
          : {}),
      };
      // Only include `images` when we have uploaded URLs — omit entirely
      // when empty so a stricter DTO (required array) won't reject a
      // text-only submission while the upload endpoint is unavailable.
      const imageUrls = images
        .map((i) => i.url)
        .filter((u): u is string => typeof u === "string" && u.length > 0);
      if (imageUrls.length > 0) {
        payload.images = imageUrls;
      }
      payload.variationTypes = variationTypes;
      {
        const active = sizeProfiles.filter((profile) => form.designedFor.includes(profile.audience));
        const typeOption = getProductTypeOption(
          form.category,
          active[0]?.productType ?? sizeProfiles[0]?.productType,
        );
        // Non-sizing product types (bags, furniture, etc.) must not persist apparel charts.
        payload.sizeProfiles = typeOption && !typeOption.sizingApplicable ? [] : toEditableSizeProfiles(active);
      }

      if (isEdit && editProduct) {
        await artisanService.updateProduct(editProduct.id, payload);
        try {
          if (editProduct.status !== "approved") {
            await artisanService.replaceProductVariations(editProduct.id, variationTypes);
          }
        } catch {
          // Product PATCH may already persist variationTypes; dedicated route is optional until BE deploys.
        }
        toast.success(editProduct.status === "approved"
          ? "Your changes have been submitted for review. Your current approved product will remain live until the review is completed."
          : "Product updated successfully!", {
          id: "success-toast",
        });
      } else {
        const created = await artisanService.createProduct(payload);
        const newId =
          created && typeof (created as Product).id === "number"
            ? (created as Product).id
            : null;
        if (newId && variationTypes.length > 0) {
          try {
            await artisanService.replaceProductVariations(newId, variationTypes);
          } catch {
            /* optional until BE deploys */
          }
        }
        toast.success("Product added successfully!");
      }
      onProductAdded();
      onOpenChange(false);
      images.forEach((i) => i.previewUrl && i.previewUrl.startsWith("blob:") && URL.revokeObjectURL(i.previewUrl));
      setImages([]);
      setVariationTypes([]);
      setSizeProfiles([]);
      setProductType("");
      setFulfillmentType("");
      setForm({
        name: "", description: "", category: "", priceMin: "", priceMax: "",
        materials: "", estimatedDelivery: "", tags: [], stockCount: "",
        designedFor: [],
      });
      setSubmitError("");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : `Failed to ${isEdit ? "update" : "add"} product. Please try again.`;
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const liveValidationErrors = collectFieldErrors();
  const hasBlockingErrors = Object.keys(liveValidationErrors).length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="commerce-dialog w-[calc(100vw-1.5rem)] max-w-2xl max-h-[calc(100dvh-3rem)] overflow-y-auto overflow-x-hidden [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Product" : "Add New Product"}</DialogTitle>
        <DialogDescription>
            {isEdit ? "Update the product details below." : "Fill in the product details below."} Fields marked with * are required.
          </DialogDescription>
        </DialogHeader>

        {isEdit && editProduct?.status === "rejected" && editProduct.rejectionReason && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm" role="note">
            <p className="font-medium text-destructive">Rejection reason</p>
            <p className="text-muted-foreground">{editProduct.rejectionReason}</p>
          </div>
        )}
        {revisionPending && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
            <p className="font-medium">Awaiting Approval</p>
            <p>A product update is awaiting admin review. You can edit again after a decision has been made.</p>
          </div>
        )}

        <div className="space-y-6 py-3">
          <div className="space-y-2">
            <Label htmlFor="product-name">Product Name *</Label>
            <Input
              id="product-name"
              placeholder="e.g. Custom Ankara Jacket"
              value={form.name}
              onChange={(e) => updateForm("name", e.target.value)}
              aria-invalid={!!fieldErrors.name}
            />
            {fieldErrors.name && (
              <p className="text-xs text-destructive">{fieldErrors.name}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="product-desc">Description *</Label>
            <Textarea
              id="product-desc"
              placeholder="Describe your product in detail — materials, what makes it special, who it's for..."
              rows={4}
              value={form.description}
              onChange={(e) => updateForm("description", e.target.value)}
              aria-invalid={!!fieldErrors.description}
            />
            {fieldErrors.description && (
              <p className="text-xs text-destructive">{fieldErrors.description}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label>Category *</Label>
            <Select value={form.category} onValueChange={(v) => { updateForm("category", v); clearFieldError("category"); }}>
              <SelectTrigger id="product-category" aria-invalid={!!fieldErrors.category}>
                <SelectValue placeholder="Select a category" />
              </SelectTrigger>
              <SelectContent className="bg-card">
                {canonicalCategories.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
                {/* Surface the legacy value only when this product still uses it
                    and it has not already been remapped to a canonical slug. */}
                {form.category &&
                  LEGACY_CATEGORY_LABELS[form.category] &&
                  !canonicalCategories.some((c) => c.value === form.category) && (
                  <SelectItem value={form.category}>
                    {LEGACY_CATEGORY_LABELS[form.category]}
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
            {fieldErrors.category && (
              <p className="text-xs text-destructive">{fieldErrors.category}</p>
            )}
          </div>

          <div className="space-y-2 rounded-xl border bg-muted/20 p-4">
            <p className="text-sm font-medium">Who is this product for?</p>
            <p className="text-xs text-muted-foreground">
              Used for clothing and footwear size charts. Colour and material options stay shared across audiences.
            </p>
            <DesignedForField
              value={form.designedFor}
              onChange={(value) => updateForm("designedFor", value)}
              required={requiresProductAudience(form.category)}
              disabled={isSubmitting}
              error={fieldErrors.designedFor}
            />
          </div>

          <ProductSizingEditor
            category={form.category}
            audiences={form.designedFor}
            value={sizeProfiles}
            onChange={(profiles) => { setSizeProfiles(profiles); clearFieldError("sizeProfiles"); }}
            onProductTypeChange={(value) => { setProductType(value); clearFieldError("productType"); clearFieldError("sizeProfiles"); }}
            disabled={isSubmitting}
            error={fieldErrors.sizeProfiles}
          />
          {fieldErrors.productType && (
            <p className="text-xs text-destructive" role="alert">{fieldErrors.productType}</p>
          )}

          <div className="space-y-2">
            <p className="text-sm font-medium">Colours, materials & other options</p>
            <p className="text-xs text-muted-foreground">
              Shared across audiences. Size charts above stay audience-specific.
            </p>
            <ProductVariationsEditor
              category={form.category}
              value={variationTypes}
              onChange={setVariationTypes}
              hideStructuredSizing={requiresProductAudience(form.category)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="priceMin">Min Price (₦) *</Label>
              <Input
                id="priceMin"
                type="number"
                min={0}
                placeholder="e.g. 20000"
                value={form.priceMin}
                onChange={(e) => updateForm("priceMin", e.target.value)}
                aria-invalid={!!fieldErrors.priceMin}
              />
              {fieldErrors.priceMin && (
                <p className="text-xs text-destructive">{fieldErrors.priceMin}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="priceMax">Max Price (₦) *</Label>
              <Input
                id="priceMax"
                type="number"
                min={0}
                placeholder="e.g. 30000"
                value={form.priceMax}
                onChange={(e) => updateForm("priceMax", e.target.value)}
                aria-invalid={!!fieldErrors.priceMax}
              />
              {fieldErrors.priceMax && (
                <p className="text-xs text-destructive">{fieldErrors.priceMax}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="materials">Materials</Label>
            <Input
              id="materials"
              placeholder="e.g. 100% Cotton Ankara Fabric"
              value={form.materials}
              onChange={(e) => updateForm("materials", e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="stockCount">Stock count (optional)</Label>
            <Input
              id="stockCount"
              type="number"
              min={0}
              placeholder="Leave empty if not tracked"
              value={form.stockCount}
              onChange={(e) => updateForm("stockCount", e.target.value)}
              className="mb-4"
            />

            <Label htmlFor="fulfillmentType">Fulfilment model</Label>
            <Select value={fulfillmentType} onValueChange={(v) => { setFulfillmentType(v as "ready_made" | "made_to_order"); clearFieldError("fulfillmentType"); }}>
              <SelectTrigger id="fulfillmentType" data-testid="fulfillment-type-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ready_made">Ready-made / in stock</SelectItem>
                <SelectItem value="made_to_order">Made to order / requires production</SelectItem>
              </SelectContent>
            </Select>
            {fieldErrors.fulfillmentType ? (
              <p className="text-xs text-destructive" role="alert">{fieldErrors.fulfillmentType}</p>
            ) : null}

            <Label htmlFor="delivery">Estimated Delivery *</Label>
            <Select value={form.estimatedDelivery} onValueChange={(value) => updateForm("estimatedDelivery", value)}>
              <SelectTrigger id="delivery" aria-invalid={!!fieldErrors.estimatedDelivery}>
                <SelectValue placeholder="Select delivery time" />
              </SelectTrigger>
              <SelectContent>
                {form.estimatedDelivery && !deliveryDaysNumber(form.estimatedDelivery) ? (
                  <SelectItem value={form.estimatedDelivery}>Existing value: {form.estimatedDelivery}</SelectItem>
                ) : null}
                {DELIVERY_DAYS.map((days) => <SelectItem key={days} value={deliveryDaysValue(days)}>{deliveryDaysValue(days)}</SelectItem>)}
              </SelectContent>
            </Select>
            {fieldErrors.estimatedDelivery ? (
              <p className="text-xs text-destructive">{fieldErrors.estimatedDelivery}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Choose an estimate from 1–100 days. Existing legacy values are preserved until changed.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label>Style Tags</Label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {STYLE_SUGGESTIONS.filter((s) => !form.tags.includes(s)).slice(0, 6).map((s) => (
                <Badge
                  key={s}
                  variant="outline"
                  className="cursor-pointer hover:bg-primary hover:text-primary-foreground text-xs"
                  onClick={() => addTag(s)}
                >
                  + {s}
                </Badge>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Add custom tag..."
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); addTag(tagInput); }
                }}
              />
              <Button type="button" variant="outline" size="sm" onClick={() => addTag(tagInput)}>
                Add
              </Button>
            </div>
            {form.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {form.tags.map((tag) => (
                  <Badge key={tag} variant="secondary" className="gap-1 text-xs">
                    {tag}
                    <X className="h-3 w-3 cursor-pointer" onClick={() => removeTag(tag)} />
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {/* Images — re-enabled. Graceful inline error if upload endpoint is down. */}
          <div className="space-y-2">
            <Label>Product Images</Label>
            <p className="text-xs text-muted-foreground">
              JPEG, PNG or WebP · max 2MB each · up to {MAX_IMAGES} images. You can submit without images if upload fails.
            </p>
            <label
              htmlFor="product-images"
              className="border border-dashed border-primary/40 rounded-lg bg-primary/5 p-6 text-center cursor-pointer hover:bg-muted/50 transition-colors block"
            >
              <input
                id="product-images"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={handleFilesSelected}
                disabled={isUploading || images.length >= MAX_IMAGES}
              />
              {isUploading ? (
                <Loader2 className="h-8 w-8 mx-auto text-muted-foreground mb-2 animate-spin" />
              ) : (
                <ImagePlus className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
              )}
              <p className="text-sm text-muted-foreground">
                {images.length >= MAX_IMAGES
                  ? `Maximum of ${MAX_IMAGES} images reached`
                  : isUploading
                  ? "Uploading…"
                  : "Click to select images"}
              </p>
            </label>

            {imageError && (
              <div className="flex items-start gap-2 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                <span>{imageError}</span>
              </div>
            )}

            {images.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mt-2">
                {images.map((img, idx) => (
                  <div key={idx} className="relative group aspect-square rounded-md overflow-hidden border">
                    <img loading="lazy" decoding="async"
                      src={img.previewUrl}
                      alt={img.name}
                      className="w-full h-full object-cover"
                      onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_IMAGE; }}
                    />
                    <button
                      type="button"
                      onClick={() => removeImage(idx)}
                      className="absolute top-1 right-1 bg-background/80 rounded-full p-1 opacity-100 transition-opacity"
                      aria-label={`Remove ${img.name}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {submitError && (
          <div className="flex items-center gap-2 text-sm text-destructive px-1">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            {submitError}
          </div>
        )}

        <DialogFooter className="sticky -bottom-6 -mx-6 border-t bg-card px-6 py-4 gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={revisionPending || hasBlockingErrors || isSubmitting || isUploading}
            aria-describedby={hasBlockingErrors ? "product-form-validation" : undefined}
            className={hasBlockingErrors ? "cursor-not-allowed opacity-60" : undefined}
            data-testid={isEdit ? "save-variations-btn" : "submit-product-btn"}
          >
            {isSubmitting ? (
              <><Loader2 className="h-4 w-4 animate-spin mr-2" /> {isEdit ? "Saving..." : "Adding..."}</>
            ) : (
              revisionPending ? "Awaiting Approval" : isEdit ? "Save Changes" : "Add Product"
            )}
          </Button>
          {hasBlockingErrors && (
            <p id="product-form-validation" className="w-full text-xs text-destructive" role="status">
              Complete the required fields before saving. {Object.values(liveValidationErrors)[0]}
            </p>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default AddProductModal;
