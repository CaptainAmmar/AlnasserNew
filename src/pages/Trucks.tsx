import React, { useState } from 'react';
import { DataGrid } from '../components/DataGrid';
import { Modal } from '../components/Modal';
import { ConfirmModal } from '../components/ConfirmModal';
import { Input, Button } from '../components/Form';
import { useFirestore } from '../hooks/useFirestore';
import { Truck } from '../types';
import { toast } from 'sonner';

export const Trucks: React.FC = () => {
  const { data: trucks, add, update, remove } = useFirestore<Truck>('trucks');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingTruck, setEditingTruck] = useState<Truck | null>(null);
  const [deletingTruck, setDeletingTruck] = useState<Truck | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [formData, setFormData] = useState<Partial<Truck>>({
    plateNumber: '',
    driverName: '',
    driverPhone: '',
  });

  const columns = [
    { key: 'plateNumber', label: 'رقم السيارة' },
    { key: 'driverName', label: 'اسم السائق' },
    { key: 'driverPhone', label: 'رقم الموبايل' },
  ];

  const handleAdd = () => {
    setEditingTruck(null);
    setFormData({
      plateNumber: '',
      driverName: '',
      driverPhone: '',
    });
    setIsModalOpen(true);
  };

  const handleEdit = (truck: Truck) => {
    setEditingTruck(truck);
    setFormData(truck);
    setIsModalOpen(true);
  };

  const handleDelete = (truck: Truck) => {
    setDeletingTruck(truck);
    setIsConfirmOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingTruck) return;
    setIsSubmitting(true);
    try {
      await remove(deletingTruck.id);
      setIsConfirmOpen(false);
      setDeletingTruck(null);
      toast.success('تم حذف السيارة بنجاح');
    } catch (err) {
      console.error("Error deleting truck:", err);
      toast.error('حدث خطأ أثناء الحذف. يرجى المحاولة مرة أخرى.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      if (editingTruck) {
        await update(editingTruck.id, formData);
        toast.success('تم تحديث بيانات السيارة بنجاح');
      } else {
        await add(formData as Omit<Truck, 'id'>);
        toast.success('تم إضافة السيارة بنجاح');
      }
      setIsModalOpen(false);
      setEditingTruck(null);
    } catch (err) {
      console.error("Error saving truck:", err);
      toast.error('حدث خطأ أثناء الحفظ. يرجى المحاولة مرة أخرى.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <DataGrid
        title="إدارة السيارات"
        columns={columns}
        data={trucks}
        onAdd={handleAdd}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />

      <ConfirmModal
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={confirmDelete}
        title="تأكيد حذف السيارة"
        message="هل أنت متأكد من حذف هذه السيارة؟ سيتم حذف كافة البيانات المرتبطة بها."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingTruck ? 'تعديل سيارة' : 'إضافة سيارة جديدة'}
        size="md"
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6">
          <Input
            label="رقم السيارة"
            value={formData.plateNumber}
            onChange={e => setFormData({ ...formData, plateNumber: e.target.value })}
            required
          />
          <Input
            label="اسم السائق"
            value={formData.driverName}
            onChange={e => setFormData({ ...formData, driverName: e.target.value })}
          />
          <Input
            label="رقم الموبايل"
            value={formData.driverPhone}
            onChange={e => setFormData({ ...formData, driverPhone: e.target.value })}
          />
          
          <div className="flex justify-end gap-3 pt-4 border-t">
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'جاري الحفظ...' : (editingTruck ? 'حفظ التعديلات' : 'إضافة السيارة')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
