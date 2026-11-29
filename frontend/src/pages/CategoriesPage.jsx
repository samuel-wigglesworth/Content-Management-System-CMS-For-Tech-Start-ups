import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "react-toastify";
import { PlusIcon, PencilSquareIcon, TrashIcon, XMarkIcon, CheckIcon } from "@heroicons/react/24/outline";
import api from "../lib/api";

export default function CategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);

  const { register, handleSubmit, reset, formState: { errors } } = useForm();

  async function load() {
    try {
      const { data } = await api.get("/categories");
      setCategories(data.data);
    } catch {
      toast.error("Failed to load categories");
    }
  }

  useEffect(() => { load(); }, []);

  async function onSubmit(values) {
    try {
      if (editing) {
        await api.put(`/categories/${editing.id}`, values);
        toast.success("Category updated");
        setEditing(null);
      } else {
        await api.post("/categories", values);
        toast.success("Category created");
        setShowForm(false);
      }
      reset();
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to save");
    }
  }

  function startEdit(cat) {
    setEditing(cat);
    setShowForm(false);
    reset({ name: cat.name, description: cat.description || "", color: cat.color });
  }

  async function deleteCategory(id) {
    if (!window.confirm("Delete category? Posts in this category will become uncategorized.")) return;
    try {
      await api.delete(`/categories/${id}`);
      toast.success("Deleted");
      load();
    } catch {
      toast.error("Failed to delete");
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Categories</h1>
        <button
          className="btn-primary flex items-center gap-2"
          onClick={() => { setShowForm(true); setEditing(null); reset({ color: "#6366f1" }); }}
        >
          <PlusIcon className="h-4 w-4" />
          New Category
        </button>
      </div>

      {/* Create / Edit Form */}
      {(showForm || editing) && (
        <div className="card border-brand-200 border-2">
          <h2 className="font-semibold text-gray-800 mb-4">{editing ? "Edit Category" : "New Category"}</h2>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="flex gap-3">
              <div className="flex-1">
                <label className="label">Name *</label>
                <input className="input" placeholder="e.g. Technology" {...register("name", { required: "Name is required" })} />
                {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name.message}</p>}
              </div>
              <div>
                <label className="label">Color</label>
                <input type="color" className="input h-10 w-16 p-1 cursor-pointer" {...register("color")} />
              </div>
            </div>
            <div>
              <label className="label">Description</label>
              <textarea rows={2} className="input resize-none" placeholder="Optional description..." {...register("description")} />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn-primary flex items-center gap-1">
                <CheckIcon className="h-4 w-4" />
                {editing ? "Update" : "Create"}
              </button>
              <button type="button" className="btn-secondary flex items-center gap-1"
                onClick={() => { setEditing(null); setShowForm(false); reset(); }}>
                <XMarkIcon className="h-4 w-4" />
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* List */}
      <div className="card p-0 divide-y divide-gray-50">
        {categories.length === 0 ? (
          <div className="py-12 text-center text-gray-400">No categories yet.</div>
        ) : (
          categories.map((cat) => (
            <div key={cat.id} className="flex items-center gap-4 px-5 py-4 hover:bg-gray-50 transition-colors">
              <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: cat.color }} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900">{cat.name}</p>
                <p className="text-xs text-gray-400">/categories/{cat.slug}</p>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => startEdit(cat)} className="p-1.5 rounded text-gray-400 hover:text-brand-600 hover:bg-brand-50 transition-colors" aria-label="Edit">
                  <PencilSquareIcon className="h-4 w-4" />
                </button>
                <button onClick={() => deleteCategory(cat.id)} className="p-1.5 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors" aria-label="Delete">
                  <TrashIcon className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
