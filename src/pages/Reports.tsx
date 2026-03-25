import React, { useState, useEffect } from 'react';
import { DataGrid } from '../components/DataGrid';
import { Modal } from '../components/Modal';
import { Input, Select, Button } from '../components/Form';
import { useFirestore } from '../hooks/useFirestore';
import { Operation, Vessel, BillOfLading, CustomsDeclaration } from '../types';
import { CUSTOMS_TYPES, OPERATION_TYPES } from '../constants';
import { Filter, Calendar, Search, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { cn } from '../components/Sidebar';
import { format, isWithinInterval, parseISO } from 'date-fns';

export const Reports: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'operations' | 'customs'>('operations');
  const { data: operations } = useFirestore<Operation>('operations');
  const { data: declarations } = useFirestore<CustomsDeclaration>('customsDeclarations');
  const { data: vessels } = useFirestore<Vessel>('vessels');
  const { data: bls } = useFirestore<BillOfLading>('billsOfLading');

  // Filters
  const [filters, setFilters] = useState({
    vesselId: '',
    blId: '',
    startDate: '',
    endDate: '',
    declType: '',
    declNumber: '',
  });

  const filteredOps = operations.filter(op => {
    const matchesVessel = !filters.vesselId || op.vesselId === filters.vesselId;
    const matchesBL = !filters.blId || op.blId === filters.blId;
    const matchesDate = (!filters.startDate || !filters.endDate) || 
      isWithinInterval(parseISO(op.timestamp), {
        start: parseISO(filters.startDate),
        end: parseISO(filters.endDate)
      });
    return matchesVessel && matchesBL && matchesDate;
  });

  const filteredDecls = declarations.filter(decl => {
    const matchesType = !filters.declType || decl.type === filters.declType;
    const matchesNumber = !filters.declNumber || decl.number.includes(filters.declNumber);
    return matchesType && matchesNumber;
  });

  const opColumns = [
    { key: 'type', label: 'النوع', render: (val: string) => val === 'loading' ? 'تحميل' : 'تفريغ' },
    { key: 'vesselId', label: 'الباخرة', render: (val: string) => vessels.find(v => v.id === val)?.name || val },
    { key: 'blId', label: 'البوليصة', render: (val: string) => bls.find(b => b.id === val)?.number || val },
    { key: 'truckId', label: 'السيارة' },
    { key: 'netWeight', label: 'الوزن الصافي' },
    { key: 'quantity', label: 'الكمية' },
    { key: 'timestamp', label: 'التاريخ والوقت', render: (val: string) => format(parseISO(val), 'yyyy-MM-dd HH:mm') },
    { key: 'employeeName', label: 'الموظف' },
  ];

  const declColumns = [
    { key: 'type', label: 'النوع', render: (val: string) => CUSTOMS_TYPES.find(t => t.value === val)?.label || val },
    { key: 'code', label: 'الرمز' },
    { key: 'number', label: 'رقم البيان' },
    { key: 'date', label: 'التاريخ' },
    { key: 'consignor', label: 'المرسل' },
    { key: 'consignee', label: 'المرسل إليه' },
    { key: 'declarant', label: 'المصرح' },
    { key: 'clearingAgent', label: 'المخلص الجمركي' },
    { key: 'vesselId', label: 'الباخرة', render: (val: string) => vessels.find(v => v.id === val)?.name || val },
    { key: 'blId', label: 'البوليصة', render: (val: string) => bls.find(b => b.id === val)?.number || val },
    { key: 'customsFees', label: 'الرسوم الجمركية' },
    { key: 'cargoType', label: 'نوع البضاعة' },
    { key: 'grossWeight', label: 'الوزن القائم' },
    { key: 'netWeight', label: 'الوزن الصافي' },
    { key: 'quantity', label: 'الكمية' },
    { key: 'unit', label: 'الوحدة' },
    { key: 'totalValue', label: 'القيمة الإجمالية' },
  ];

  return (
    <div className="space-y-8">
      {/* Tabs */}
      <div className="flex p-1 bg-slate-100 rounded-2xl w-fit">
        <button
          onClick={() => setActiveTab('operations')}
          className={cn(
            "px-6 py-2.5 rounded-xl font-bold text-sm transition-all",
            activeTab === 'operations' ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
          )}
        >
          تقارير عمليات التشغيل
        </button>
        <button
          onClick={() => setActiveTab('customs')}
          className={cn(
            "px-6 py-2.5 rounded-xl font-bold text-sm transition-all",
            activeTab === 'customs' ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
          )}
        >
          تقارير البيانات الجمركية
        </button>
      </div>

      {/* Filters */}
      <div className="p-6 bg-white rounded-2xl shadow-sm border border-slate-100 space-y-6">
        <div className="flex items-center gap-2 text-blue-900 font-bold">
          <Filter size={20} />
          <span>نظام الفلترة المتقدم</span>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {activeTab === 'operations' ? (
            <>
              <Select
                label="الباخرة"
                options={vessels.map(v => ({ value: v.id, label: v.name }))}
                value={filters.vesselId}
                onChange={e => setFilters({ ...filters, vesselId: e.target.value })}
              />
              <Select
                label="رقم البوليصة"
                options={bls.filter(b => !filters.vesselId || b.vesselId === filters.vesselId).map(b => ({ value: b.id, label: b.number }))}
                value={filters.blId}
                onChange={e => setFilters({ ...filters, blId: e.target.value })}
              />
              <Input
                label="من تاريخ"
                type="date"
                value={filters.startDate}
                onChange={e => setFilters({ ...filters, startDate: e.target.value })}
              />
              <Input
                label="إلى تاريخ"
                type="date"
                value={filters.endDate}
                onChange={e => setFilters({ ...filters, endDate: e.target.value })}
              />
            </>
          ) : (
            <>
              <Select
                label="نوع البيان"
                options={CUSTOMS_TYPES}
                value={filters.declType}
                onChange={e => setFilters({ ...filters, declType: e.target.value })}
              />
              <Input
                label="رقم البيان"
                value={filters.declNumber}
                onChange={e => setFilters({ ...filters, declNumber: e.target.value })}
              />
            </>
          )}
          
          <div className="flex items-end">
            <Button
              variant="secondary"
              onClick={() => setFilters({ vesselId: '', blId: '', startDate: '', endDate: '', declType: '', declNumber: '' })}
              className="w-full"
            >
              إعادة تعيين
            </Button>
          </div>
        </div>
      </div>

      {/* Results */}
      {activeTab === 'operations' ? (
        <DataGrid
          title="نتائج عمليات التشغيل"
          columns={opColumns}
          data={filteredOps}
          canAdd={false}
          canEdit={true}
          canDelete={false}
        />
      ) : (
        <DataGrid
          title="نتائج البيانات الجمركية"
          columns={declColumns}
          data={filteredDecls}
          canAdd={false}
          canEdit={true}
          canDelete={false}
        />
      )}
    </div>
  );
};
