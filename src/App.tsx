/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Plus, 
  Search, 
  Filter, 
  MoreVertical, 
  Edit2, 
  Trash2, 
  CheckCircle2, 
  Clock, 
  Send, 
  Inbox, 
  Eye,
  LayoutDashboard,
  ChevronDown,
  X,
  AlertCircle,
  BarChart3,
  Calendar,
  PieChart as PieChartIcon,
  Image as ImageIcon,
  FileText,
  Upload
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  PieChart,
  Pie
} from 'recharts';
import { format } from 'date-fns';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { SupportRequest, RequestStatus, Stats } from './types';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const STATUS_OPTIONS: RequestStatus[] = ['Đã gửi', 'Đã tiếp nhận', 'Đang xử lý', 'Đã xử lý', 'Theo dõi', 'Không thể xử lý'];

const STATUS_COLORS: Record<RequestStatus, string> = {
  'Đã gửi': 'bg-blue-100 text-blue-700 border-blue-200',
  'Đã tiếp nhận': 'bg-indigo-100 text-indigo-700 border-indigo-200',
  'Đang xử lý': 'bg-amber-100 text-amber-700 border-amber-200',
  'Đã xử lý': 'bg-emerald-100 text-emerald-700 border-emerald-200',
  'Theo dõi': 'bg-purple-100 text-purple-700 border-purple-200',
  'Không thể xử lý': 'bg-red-100 text-red-700 border-red-200',
};

const CHART_COLORS = ['#3b82f6', '#6366f1', '#f59e0b', '#10b981', '#a855f7'];

export default function App() {
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState<SupportRequest | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<SupportRequest | null>(null);
  const [requestToDeleteId, setRequestToDeleteId] = useState<number | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  
  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [deptFilter, setDeptFilter] = useState<string>('All');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const fetchRequests = async () => {
    try {
      const res = await fetch('/api/requests');
      const data = await res.json();
      setRequests(data);
    } catch (error) {
      console.error('Error fetching requests:', error);
    }
  };

  const fetchStats = async () => {
    try {
      const res = await fetch('/api/stats');
      const data = await res.json();
      setStats(data);
    } catch (error) {
      console.error('Error fetching stats:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
    fetchStats();
  }, []);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const payload = {
      content: formData.get('content'),
      department: formData.get('department'),
      request_time: formData.get('request_time'),
      receiver: formData.get('receiver'),
      status: formData.get('status'),
      error_details: formData.get('error_details'),
      evidence_image: imagePreview,
    };

    try {
      if (editingRequest) {
        await fetch(`/api/requests/${editingRequest.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        await fetch('/api/requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }
      setIsModalOpen(false);
      setEditingRequest(null);
      setImagePreview(null);
      fetchRequests();
      fetchStats();
    } catch (error) {
      console.error('Error saving request:', error);
    }
  };

  const handleDelete = async () => {
    if (!requestToDeleteId) return;
    const id = requestToDeleteId;
    
    // Optimistic update: remove the request from the local state immediately
    const originalRequests = [...requests];
    setRequests(prev => prev.filter(req => req.id !== id));
    setIsDeleteConfirmOpen(false);
    
    try {
      const response = await fetch(`/api/requests/${id}`, { method: 'DELETE' });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Lỗi khi xóa yêu cầu');
      }
      
      // Refresh stats in background
      fetchStats();
      
      // Close any open modals
      setIsModalOpen(false);
      setIsDetailOpen(false);
      setEditingRequest(null);
      setSelectedRequest(null);
      setRequestToDeleteId(null);
      
    } catch (error) {
      // Rollback on error
      setRequests(originalRequests);
      console.error('Error deleting request:', error);
      alert(error instanceof Error ? error.message : 'Không thể xóa yêu cầu. Vui lòng thử lại.');
    }
  };

  const confirmDelete = (id: number) => {
    setRequestToDeleteId(id);
    setIsDeleteConfirmOpen(true);
  };

  const handleStatusChange = async (id: number, newStatus: RequestStatus) => {
    const request = requests.find(r => r.id === id);
    if (!request) return;

    const payload = { ...request, status: newStatus };

    try {
      const response = await fetch(`/api/requests/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      
      if (!response.ok) throw new Error('Failed to update status');
      
      fetchRequests();
      fetchStats();
    } catch (error) {
      console.error('Error updating status:', error);
      alert('Không thể cập nhật trạng thái. Vui lòng thử lại.');
    }
  };

  const filteredRequests = useMemo(() => {
    return requests.filter(req => {
      const matchesSearch = req.content.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          req.department.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          req.receiver.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (req.error_details?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false);
      const matchesStatus = statusFilter === 'All' || req.status === statusFilter;
      const matchesDept = deptFilter === 'All' || req.department === deptFilter;
      
      const requestDate = new Date(req.request_time);
      const matchesStartDate = !startDate || requestDate >= new Date(startDate);
      const matchesEndDate = !endDate || requestDate <= new Date(endDate + 'T23:59:59');
      
      return matchesSearch && matchesStatus && matchesDept && matchesStartDate && matchesEndDate;
    });
  }, [requests, searchTerm, statusFilter, deptFilter, startDate, endDate]);

  const departments = useMemo(() => {
    const depts = new Set(requests.map(r => r.department));
    return Array.from(depts);
  }, [requests]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 p-2 rounded-lg">
              <LayoutDashboard className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Quản Lý Yêu Cầu Phần Mềm</h1>
          </div>
          <button
            onClick={() => {
              setEditingRequest(null);
              setImagePreview(null);
              setIsModalOpen(true);
            }}
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Tạo yêu cầu mới
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard 
            title="Tổng yêu cầu" 
            value={stats?.total || 0} 
            icon={<Inbox className="w-5 h-5 text-blue-600" />}
            color="blue"
          />
          <StatCard 
            title="Đang xử lý" 
            value={stats?.processing || 0} 
            icon={<Clock className="w-5 h-5 text-amber-600" />}
            color="amber"
          />
          <StatCard 
            title="Đã hoàn thành" 
            value={stats?.completed || 0} 
            icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />}
            color="emerald"
          />
          <StatCard 
            title="Tỷ lệ hoàn thành" 
            value={stats?.total ? Math.round((stats.completed / stats.total) * 100) : 0} 
            unit="%"
            icon={<BarChart3 className="w-5 h-5 text-indigo-600" />}
            color="indigo"
          />
        </div>

        {/* Charts Row - Compact */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-4 flex items-center gap-2">
              <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
              Theo ngày (14 ngày)
            </h3>
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats?.daily || []}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis 
                    dataKey="date" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fontSize: 9, fill: '#94a3b8' }}
                    tickFormatter={(value) => format(new Date(value), 'dd/MM')}
                  />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: '#94a3b8' }} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontSize: '11px' }}
                    labelFormatter={(label) => format(new Date(label), 'dd/MM/yyyy')}
                  />
                  <Bar dataKey="count" fill="#6366f1" radius={[3, 3, 0, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-4 flex items-center gap-2">
              <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
              Theo tháng
            </h3>
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats?.monthly || []}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis 
                    dataKey="month" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fontSize: 9, fill: '#94a3b8' }}
                    tickFormatter={(value) => {
                      const [year, month] = value.split('-');
                      return `${month}/${year.slice(2)}`;
                    }}
                  />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: '#94a3b8' }} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontSize: '11px' }}
                    labelFormatter={(label) => {
                      const [year, month] = label.split('-');
                      return `Tháng ${month}/${year}`;
                    }}
                  />
                  <Bar dataKey="count" fill="#818cf8" radius={[3, 3, 0, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-4 flex items-center gap-2">
              <PieChartIcon className="w-3.5 h-3.5 text-indigo-600" />
              Trạng thái
            </h3>
            <div className="h-40 w-full flex items-center">
              <div className="w-1/2 h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats?.byStatus || []}
                      cx="50%"
                      cy="50%"
                      innerRadius={35}
                      outerRadius={50}
                      paddingAngle={4}
                      dataKey="count"
                      nameKey="status"
                    >
                      {(stats?.byStatus || []).map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', fontSize: '11px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="w-1/2 space-y-1.5 pl-2">
                {(stats?.byStatus || []).slice(0, 4).map((item, index) => (
                  <div key={item.status} className="flex items-center justify-between text-[10px]">
                    <div className="flex items-center gap-1.5 truncate">
                      <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}></div>
                      <span className="text-slate-500 truncate">{item.status}</span>
                    </div>
                    <span className="font-bold text-slate-900">{item.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          {/* Main Content - Table */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              {/* Filters Bar */}
              <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row gap-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Tìm kiếm nội dung, đơn vị, chi tiết lỗi..."
                    className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <div className="flex gap-2">
                  <select
                    className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="All">Tất cả trạng thái</option>
                    {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <select
                    className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                  >
                    <option value="All">Tất cả đơn vị</option>
                    {departments.map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                  <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2 py-1">
                    <Calendar className="w-4 h-4 text-slate-400" />
                    <input 
                      type="date" 
                      className="text-sm focus:outline-none" 
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                    <span className="text-slate-400">-</span>
                    <input 
                      type="date" 
                      className="text-sm focus:outline-none" 
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                    />
                    {(startDate || endDate) && (
                      <button 
                        onClick={() => { setStartDate(''); setEndDate(''); }}
                        className="p-1 hover:bg-slate-100 rounded-full text-slate-400"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/50 text-slate-500 text-xs uppercase tracking-wider font-semibold">
                      <th className="px-6 py-4 border-b border-slate-200">STT</th>
                      <th className="px-6 py-4 border-b border-slate-200">Nội dung yêu cầu</th>
                      <th className="px-6 py-4 border-b border-slate-200">Đơn vị</th>
                      <th className="px-6 py-4 border-b border-slate-200">Thời gian</th>
                      <th className="px-6 py-4 border-b border-slate-200">Người nhận</th>
                      <th className="px-6 py-4 border-b border-slate-200">Trạng thái</th>
                      <th className="px-6 py-4 border-b border-slate-200 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <AnimatePresence initial={false}>
                      {filteredRequests.map((req, index) => (
                        <motion.tr 
                          key={req.id} 
                          layout
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          transition={{ duration: 0.2 }}
                          className="hover:bg-slate-50/80 transition-colors group"
                        >
                          <td className="px-6 py-4 text-sm font-mono text-slate-400">#{index + 1}</td>
                          <td className="px-6 py-4">
                            <div className="flex flex-col gap-1">
                              <p className="text-sm font-medium text-slate-900 line-clamp-1">{req.content}</p>
                              {req.evidence_image && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-indigo-500 font-medium">
                                  <ImageIcon className="w-3 h-3" /> Có hình ảnh
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <span className="text-sm text-slate-600">{req.department}</span>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex flex-col">
                              <span className="text-sm text-slate-900">{format(new Date(req.request_time), 'dd/MM/yyyy')}</span>
                              <span className="text-xs text-slate-400">{format(new Date(req.request_time), 'HH:mm')}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <span className="text-sm text-slate-600">{req.receiver}</span>
                          </td>
                          <td className="px-6 py-4">
                            <select
                              value={req.status}
                              onChange={(e) => handleStatusChange(req.id, e.target.value as RequestStatus)}
                              className={cn(
                                "inline-flex items-center px-2 py-1 rounded-lg text-xs font-medium border focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all cursor-pointer",
                                STATUS_COLORS[req.status]
                              )}
                            >
                              {STATUS_OPTIONS.map(status => (
                                <option key={status} value={status} className="bg-white text-slate-900">
                                  {status}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="flex justify-end gap-2">
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedRequest(req);
                                  setIsDetailOpen(true);
                                }}
                                className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                                title="Xem chi tiết"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingRequest(req);
                                  setImagePreview(req.evidence_image || null);
                                  setIsModalOpen(true);
                                }}
                                className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors"
                                title="Sửa"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  console.log('Deleting request ID:', req.id);
                                  confirmDelete(req.id);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 text-red-600 hover:bg-red-50 rounded-md transition-colors text-xs font-medium border border-transparent hover:border-red-100"
                                title="Xóa yêu cầu"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Xóa</span>
                              </button>
                            </div>
                          </td>
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                    {filteredRequests.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-6 py-12 text-center">
                          <div className="flex flex-col items-center gap-2 text-slate-400">
                            <Inbox className="w-8 h-8 opacity-20" />
                            <p>Không tìm thấy yêu cầu nào</p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
        </div>
      </main>

      {/* Modal: Create/Edit */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
                <h2 className="text-lg font-bold text-slate-900">
                  {editingRequest ? 'Chỉnh sửa yêu cầu' : 'Tạo yêu cầu mới'}
                </h2>
                <button 
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSave} className="p-6 space-y-6 overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Nội dung yêu cầu</label>
                      <input
                        name="content"
                        required
                        defaultValue={editingRequest?.content}
                        placeholder="Tiêu đề yêu cầu..."
                        className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">Đơn vị yêu cầu</label>
                        <input
                          name="department"
                          required
                          defaultValue={editingRequest?.department}
                          placeholder="Tên đơn vị..."
                          className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">Người nhận</label>
                        <input
                          name="receiver"
                          required
                          defaultValue={editingRequest?.receiver}
                          placeholder="Tên người nhận..."
                          className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">Thời gian gửi</label>
                        <input
                          type="datetime-local"
                          name="request_time"
                          required
                          defaultValue={editingRequest?.request_time ? format(new Date(editingRequest.request_time), "yyyy-MM-dd'T'HH:mm") : format(new Date(), "yyyy-MM-dd'T'HH:mm")}
                          className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">Trạng thái</label>
                        <select
                          name="status"
                          defaultValue={editingRequest?.status || 'Đã gửi'}
                          className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                        >
                          {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Chi tiết lỗi / Bằng chứng</label>
                      <textarea
                        name="error_details"
                        defaultValue={editingRequest?.error_details}
                        placeholder="Mô tả chi tiết lỗi, các bước tái hiện..."
                        className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all min-h-[120px]"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                        <ImageIcon className="w-4 h-4" /> Hình ảnh bằng chứng
                      </label>
                      <div className="relative group">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageChange}
                          className="hidden"
                          id="evidence-upload"
                        />
                        <label
                          htmlFor="evidence-upload"
                          className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-200 rounded-xl cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/50 transition-all overflow-hidden"
                        >
                          {imagePreview ? (
                            <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                          ) : (
                            <div className="flex flex-col items-center gap-2 text-slate-400">
                              <Upload className="w-6 h-6" />
                              <span className="text-xs">Tải lên hình ảnh</span>
                            </div>
                          )}
                        </label>
                        {imagePreview && (
                          <button
                            type="button"
                            onClick={() => setImagePreview(null)}
                            className="absolute top-2 right-2 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="pt-4 flex gap-3">
                  {editingRequest && (
                    <button
                      type="button"
                      onClick={() => confirmDelete(editingRequest.id)}
                      className="px-4 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl font-semibold transition-colors flex items-center gap-2"
                    >
                      <Trash2 className="w-4 h-4" /> Xóa
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition-colors"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold transition-colors shadow-lg shadow-indigo-500/20"
                  >
                    {editingRequest ? 'Cập nhật' : 'Lưu yêu cầu'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal: Details View */}
      <AnimatePresence>
        {isDetailOpen && selectedRequest && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDetailOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className={cn("p-2 rounded-lg", STATUS_COLORS[selectedRequest.status])}>
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{selectedRequest.content}</h2>
                    <p className="text-xs text-slate-500">ID: #{selectedRequest.id} • {selectedRequest.department}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsDetailOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 overflow-y-auto space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-400 uppercase">Người nhận</p>
                    <p className="text-sm font-medium text-slate-900">{selectedRequest.receiver}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-400 uppercase">Thời gian gửi</p>
                    <p className="text-sm font-medium text-slate-900">{format(new Date(selectedRequest.request_time), 'HH:mm dd/MM/yyyy')}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-400 uppercase">Trạng thái</p>
                    <span className={cn(
                      "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border",
                      STATUS_COLORS[selectedRequest.status]
                    )}>
                      {selectedRequest.status}
                    </span>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-500" /> Chi tiết lỗi
                    </h3>
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                      {selectedRequest.error_details || "Không có mô tả chi tiết."}
                    </div>
                  </div>

                  {selectedRequest.evidence_image && (
                    <div className="space-y-2">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <ImageIcon className="w-4 h-4 text-indigo-500" /> Hình ảnh bằng chứng
                      </h3>
                      <div className="rounded-xl overflow-hidden border border-slate-200">
                        <img 
                          src={selectedRequest.evidence_image} 
                          alt="Evidence" 
                          className="w-full h-auto max-h-[400px] object-contain bg-slate-100"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-3">
                <button
                  onClick={() => confirmDelete(selectedRequest.id)}
                  className="px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg text-sm font-semibold transition-colors flex items-center gap-2"
                >
                  <Trash2 className="w-4 h-4" /> Xóa yêu cầu
                </button>
                <button
                  onClick={() => {
                    setIsDetailOpen(false);
                    setEditingRequest(selectedRequest);
                    setImagePreview(selectedRequest.evidence_image || null);
                    setIsModalOpen(true);
                  }}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700 transition-colors flex items-center gap-2"
                >
                  <Edit2 className="w-4 h-4" /> Chỉnh sửa
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal: Delete Confirmation */}
      <AnimatePresence>
        {isDeleteConfirmOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDeleteConfirmOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 text-center"
            >
              <div className="w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2">Xác nhận xóa?</h3>
              <p className="text-sm text-slate-500 mb-6">
                Bạn có chắc chắn muốn xóa yêu cầu này? Thao tác này không thể hoàn tác và dữ liệu sẽ bị mất vĩnh viễn.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setIsDeleteConfirmOpen(false)}
                  className="flex-1 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition-colors"
                >
                  Hủy
                </button>
                <button
                  onClick={handleDelete}
                  className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-semibold transition-colors shadow-lg shadow-red-500/20"
                >
                  Xóa ngay
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function StatCard({ title, value, icon, color, unit = '' }: { title: string; value: number | string; icon: React.ReactNode; color: string; unit?: string }) {
  const colorMap: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-600',
    amber: 'bg-amber-50 text-amber-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    indigo: 'bg-indigo-50 text-indigo-600',
  };

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex items-start justify-between">
      <div className="space-y-1">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <div className="flex items-baseline gap-1">
          <span className="text-2xl font-bold text-slate-900">{value}</span>
          {unit && <span className="text-sm font-medium text-slate-400">{unit}</span>}
        </div>
      </div>
      <div className={cn("p-2.5 rounded-xl", colorMap[color])}>
        {icon}
      </div>
    </div>
  );
}
