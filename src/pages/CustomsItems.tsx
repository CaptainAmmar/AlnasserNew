import React, { useState } from 'react';
import { DataGrid } from '../components/DataGrid';
import { Modal } from '../components/Modal';
import { ConfirmModal } from '../components/ConfirmModal';
import { Input, Button, Textarea } from '../components/Form';
import { useFirestore } from '../hooks/useFirestore';
import { CustomsItem } from '../types';
import { FileText, Upload, Loader2, Trash2 } from 'lucide-react';
import { cn } from '../components/Sidebar';
import * as pdfjs from 'pdfjs-dist';
import { GoogleGenAI, Type } from "@google/genai";

// Set worker source for pdfjs using Vite's worker loader
// @ts-ignore - TypeScript doesn't know about the ?url suffix
import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';
pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;

export const CustomsItems: React.FC = () => {
  const { data: items, add, update, remove } = useFirestore<CustomsItem>('customsItems');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [editingItem, setEditingItem] = useState<CustomsItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<CustomsItem | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isClearAllConfirmOpen, setIsClearAllConfirmOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [formData, setFormData] = useState<Partial<CustomsItem>>({
    code: '',
    description: '',
    unit: '',
    customsDuty: 0,
    serviceFee: 0,
    exportDuty: 0,
    notes: '',
  });

  const columns = [
    { key: 'code', label: 'البند الجمركي' },
    { key: 'description', label: 'الوصف' },
    { key: 'unit', label: 'الوحدة' },
    { key: 'customsDuty', label: 'الرسم الجمركي' },
    { key: 'serviceFee', label: 'بدل خدمات' },
    { key: 'exportDuty', label: 'رسم التصدير' },
    { key: 'notes', label: 'ملاحظات' },
  ];

  const handleAdd = () => {
    setEditingItem(null);
    setFormData({
      code: '',
      description: '',
      unit: '',
      customsDuty: 0,
      serviceFee: 0,
      exportDuty: 0,
      notes: '',
    });
    setIsModalOpen(true);
  };

  const handleEdit = (item: CustomsItem) => {
    setEditingItem(item);
    setFormData(item);
    setIsModalOpen(true);
  };

  const handleDelete = (item: CustomsItem) => {
    setDeletingItem(item);
    setIsConfirmOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingItem) return;
    try {
      await remove(deletingItem.id);
      setIsConfirmOpen(false);
    } catch (err) {
      console.error("Error deleting customs item:", err);
      alert('حدث خطأ أثناء الحذف. يرجى المحاولة مرة أخرى.');
    }
  };

  const handleClearAll = () => {
    if (items.length === 0) return;
    setIsClearAllConfirmOpen(true);
  };

  const confirmClearAll = async () => {
    setIsClearing(true);
    try {
      // Delete all items one by one
      // In a real production app, a batch delete or cloud function would be better
      for (const item of items) {
        await remove(item.id);
      }
      setIsClearAllConfirmOpen(false);
    } catch (err) {
      console.error("Error clearing customs items:", err);
      alert('حدث خطأ أثناء مسح البيانات. يرجى المحاولة مرة أخرى.');
    } finally {
      setIsClearing(false);
    }
  };

  const handleImportPDF = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      // Use Uint8Array for better compatibility with pdfjs
      const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
      const pdf = await loadingTask.promise;
      
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const allNewItems: Omit<CustomsItem, 'id'>[] = [];

      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        
        // Group items by their y-coordinate (transform[5])
        const linesMap: { [key: number]: any[] } = {};
        textContent.items.forEach((item: any) => {
          if (!item.str || !item.str.trim()) return;
          const y = Math.round(item.transform[5] / 5) * 5;
          if (!linesMap[y]) linesMap[y] = [];
          linesMap[y].push(item);
        });

        const sortedY = Object.keys(linesMap).map(Number).sort((a, b) => b - a);
        let pageText = "";

        sortedY.forEach(y => {
          const lineItems = linesMap[y].sort((a, b) => a.transform[4] - b.transform[4]);
          let lineText = "";
          let lastX = -1;
          
          lineItems.forEach(item => {
            if (lastX !== -1 && item.transform[4] - lastX > 15) {
              lineText += "    ";
            }
            lineText += item.str;
            lastX = item.transform[4] + (item.width || 0);
          });
          
          if (lineText.trim()) {
            pageText += lineText + "\n";
          }
        });

        if (!pageText.trim()) continue;

        console.log(`Extracted Text from Page ${i}:\n`, pageText);

        const prompt = `
          Extract customs items from the following text extracted from page ${i} of a PDF. 
          The text contains a table with columns like: Customs Code (البند الجمركي), Description (الوصف), Unit (الوحدة), Customs Duty (الرسم الجمركي), Service Fee (بدل خدمات), Export Duty (رسم التصدير), and Notes (ملاحظات).
          
          IMPORTANT: Extract EVERY single row from the text. Do not skip any.
          Only return the JSON array, no other text.
          
          Text:
          ${pageText}
        `;

        try {
          const aiResponse = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: [{ parts: [{ text: prompt }] }],
            config: { 
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    code: { type: Type.STRING },
                    description: { type: Type.STRING },
                    unit: { type: Type.STRING },
                    customsDuty: { type: Type.NUMBER },
                    serviceFee: { type: Type.NUMBER },
                    exportDuty: { type: Type.NUMBER },
                    notes: { type: Type.STRING },
                  },
                  required: ["code", "description"]
                }
              }
            }
          });

          const text = aiResponse.text;
          if (text) {
            const pageItems: any[] = JSON.parse(text);
            if (Array.isArray(pageItems)) {
              allNewItems.push(...pageItems);
            }
          }
        } catch (err) {
          console.error(`Error parsing Page ${i} with Gemini:`, err);
        }
      }

      if (allNewItems.length > 0) {
        let addedCount = 0;
        let skippedCount = 0;
        let errorCount = 0;

        for (const item of allNewItems) {
          try {
            const sanitizedItem = {
              code: String(item.code || ''),
              description: String(item.description || ''),
              unit: String(item.unit || ''),
              customsDuty: Number(item.customsDuty) || 0,
              serviceFee: Number(item.serviceFee) || 0,
              exportDuty: Number(item.exportDuty) || 0,
              notes: String(item.notes || ''),
            };

            if (!sanitizedItem.code || !sanitizedItem.description) continue;

            const existing = items.find(i => i.code === sanitizedItem.code);
            if (existing) {
              skippedCount++;
              continue;
            }
            await add(sanitizedItem);
            addedCount++;
          } catch (err) {
            console.error(`Error adding item ${item.code}:`, err);
            errorCount++;
          }
        }
        
        let message = `تم استيراد ${addedCount} بند بنجاح.`;
        if (skippedCount > 0) message += `\nتم تخطي ${skippedCount} بند موجود مسبقاً.`;
        if (errorCount > 0) message += `\nفشل استيراد ${errorCount} بند.`;
        
        alert(message);
      } else {
        alert('لم يتم العثور على بيانات صالحة في الملف. يرجى التأكد من تنسيق الملف.');
      }
    } catch (err) {
      console.error("Error importing PDF:", err);
      alert('حدث خطأ أثناء استيراد الملف. يرجى التأكد من أنه ملف PDF صالح.');
    } finally {
      setIsImporting(false);
      e.target.value = ''; // Reset input
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      if (editingItem) {
        await update(editingItem.id, formData);
      } else {
        await add(formData as Omit<CustomsItem, 'id'>);
      }
      setIsModalOpen(false);
    } catch (err) {
      console.error("Error saving customs item:", err);
      alert('حدث خطأ أثناء الحفظ. يرجى المحاولة مرة أخرى.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-end gap-3">
        <Button 
          variant="secondary" 
          className="bg-red-50 text-red-600 hover:bg-red-100 border-red-200"
          onClick={handleClearAll}
          disabled={items.length === 0 || isClearing}
        >
          {isClearing ? <Loader2 size={18} className="animate-spin" /> : <Trash2 size={18} />}
          <span>مسح كافة السجلات</span>
        </Button>
        <label className={cn(
          "flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-colors shadow-sm font-bold text-sm cursor-pointer",
          isImporting && "opacity-50 cursor-not-allowed"
        )}>
          {isImporting ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />}
          <span>استيراد من PDF</span>
          <input 
            type="file" 
            accept=".pdf" 
            onChange={handleImportPDF} 
            className="hidden" 
            disabled={isImporting}
          />
        </label>
      </div>

      <DataGrid
        title="إدارة البنود الجمركية"
        columns={columns}
        data={items}
        onAdd={handleAdd}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />

      <ConfirmModal
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={confirmDelete}
        title="تأكيد حذف البند الجمركي"
        message="هل أنت متأكد من حذف هذا البند الجمركي؟ سيتم حذف كافة البيانات المرتبطة به."
      />

      <ConfirmModal
        isOpen={isClearAllConfirmOpen}
        onClose={() => setIsClearAllConfirmOpen(false)}
        onConfirm={confirmClearAll}
        title="تأكيد مسح كافة البيانات"
        message="هل أنت متأكد من مسح كافة البنود الجمركية؟ لا يمكن التراجع عن هذا الإجراء."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingItem ? 'تعديل بند جمركي' : 'إضافة بند جمركي جديد'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Input
            label="البند الجمركي"
            value={formData.code}
            onChange={e => setFormData({ ...formData, code: e.target.value })}
            required
          />
          <Input
            label="الوصف"
            value={formData.description}
            onChange={e => setFormData({ ...formData, description: e.target.value })}
            required
          />
          <Input
            label="الوحدة"
            value={formData.unit}
            onChange={e => setFormData({ ...formData, unit: e.target.value })}
            required
          />
          <Input
            label="الرسم الجمركي"
            type="number"
            value={formData.customsDuty}
            onChange={e => setFormData({ ...formData, customsDuty: Number(e.target.value) })}
            required
          />
          <Input
            label="بدل خدمات"
            type="number"
            value={formData.serviceFee}
            onChange={e => setFormData({ ...formData, serviceFee: Number(e.target.value) })}
            required
          />
          <Input
            label="رسم التصدير"
            type="number"
            value={formData.exportDuty}
            onChange={e => setFormData({ ...formData, exportDuty: Number(e.target.value) })}
            required
          />
          <div className="md:col-span-2">
            <Textarea
              label="ملاحظات"
              value={formData.notes}
              onChange={e => setFormData({ ...formData, notes: e.target.value })}
              rows={3}
            />
          </div>
          
          <div className="md:col-span-2 flex justify-end gap-3 pt-4 border-t">
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'جاري الحفظ...' : (editingItem ? 'حفظ التعديلات' : 'إضافة البند')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
