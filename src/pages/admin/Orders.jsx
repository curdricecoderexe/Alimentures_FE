import React, { useState, useEffect } from 'react';
import ShipmentIssueBadge from '../../components/ShipmentIssueBadge';
import DeleteOrdersDialog from '../../components/admin/DeleteOrdersDialog';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Card, CardContent } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription
} from '../../components/ui/dialog';
import { Label } from '../../components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';
import { Eye, Search, Filter, Calendar, Package, ChevronRight, Download, FileSpreadsheet, FileText, MapPin, Check, Trash2, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { authenticatedFetch } from '../../lib/api';
import ShiprocketPanel from '../../components/ShiprocketPanel';
import CustomerContact from '../../components/admin/CustomerContact';

/** Orders placed through the WhatsApp bot (source: 'whatsapp'). */
function WaBadge({ order }) {
  if (order?.source !== 'whatsapp') return null;
  return (
    <span className="ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[9px] font-bold uppercase tracking-wider align-middle" title="Ordered on WhatsApp">
      <MessageCircle className="h-2.5 w-2.5" /> WhatsApp
    </span>
  );
}
import { cityLine, fullAddress } from '../../lib/customerInfo';
import PaymentResolvePanel, { PaymentRecord } from '../../components/admin/PaymentResolvePanel';
import { isUnpaidOrder } from '../../lib/orderPayment';
import { RefreshCw } from 'lucide-react';

// --- MOCK DATA ---
const initialOrders = [];

const StatusBadge = ({ status }) => {
  const normalizedStatus = (status || '').toLowerCase();

  const badgeClassMap = {
    'delivered': 'badge-delivered',
    'out_for_delivery': 'badge-shipped',
    'shipped': 'badge-shipped',
    'packed': 'badge-packed',
    'processing': 'badge-pending',
    'pending': 'badge-pending',
    'payment_pending': 'badge-pending',
    'payment_failed': 'badge-failed',
    'cancelled': 'badge-failed',
    'refunded': 'badge-failed',
    'payment_successful_no_stock': 'badge-failed',
  };

  const labelMap = {
    'delivered': 'Delivered',
    'out_for_delivery': 'Out for Delivery',
    'shipped': 'Shipped',
    'packed': 'Packed',
    'processing': 'Processing',
    'pending': 'Placed',
    'payment_pending': 'Awaiting Payment',
    'payment_failed': 'Failed',
    'cancelled': 'Cancelled',
    'refunded': 'Refunded',
    'payment_successful_no_stock': 'Paid · Out of Stock',
  };

  return (
    <Badge variant="outline" className={`px-2.5 py-1 rounded-xl border font-bold text-[9.5px] uppercase tracking-wider shrink-0 max-w-max shadow-none ${badgeClassMap[normalizedStatus] || 'badge-pending'}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current mr-1.5 animate-pulse shrink-0" />
      <span className="truncate">{labelMap[normalizedStatus] || status}</span>
    </Badge>
  );
};

import TableSkeleton from '../../components/skeletons/TableSkeleton';
import useSkeletonLoader from '../../hooks/useSkeletonLoader';

const METHOD_LABELS = { upi: 'UPI', card: 'Card', netbanking: 'Netbanking', wallet: 'Wallet', emi: 'EMI', paylater: 'Pay Later', bank_transfer: 'Bank Transfer', cash: 'Cash', razorpay_link: 'Payment Link', other: 'Other' };

/** Human-readable payment type for an order (COD / UPI / Card / Online …). */
const paymentLabel = (order) => {
  const pm = order?.customerInfo?.paymentMethod;
  if (pm === 'cod') return 'Cash on Delivery';
  if (pm === 'razorpay') {
    const d = order?.paymentDetails;
    if (d?.method) {
      const m = METHOD_LABELS[d.method] || d.method;
      return d.detail ? `${m} · ${d.detail}` : m;
    }
    return 'Online (Razorpay)';
  }
  return pm || '—';
};

/** Short tag for tables: COD / UPI / CARD / ONLINE. */
const paymentTag = (order) => {
  const pm = order?.customerInfo?.paymentMethod;
  if (pm === 'cod') return 'COD';
  if (pm === 'razorpay') return (METHOD_LABELS[order?.paymentDetails?.method] || 'Online').toUpperCase();
  return (pm || '—').toUpperCase();
};

export default function AdminOrders() {
  const [searchParams] = useSearchParams();
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [orders, setOrders] = useState(initialOrders);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const showSkeleton = useSkeletonLoader(isLoading);

  // Ask Razorpay about every unpaid order and confirm the ones actually paid.
  const syncPayments = async () => {
    setSyncing(true);
    try {
      const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/orders/admin/sync-payments`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      });
      if (!res) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(data?.error || 'Sync failed'); return; }
      const n = data.data?.confirmed?.length || 0;
      if (n) toast.success(`${n} paid order${n > 1 ? 's' : ''} confirmed from Razorpay`);
      else toast.info(`Checked ${data.data?.checked || 0} unpaid order(s) — no new Razorpay payments found`);
      if (n) fetchOrders(true);
    } catch {
      toast.error('Network error');
    } finally {
      setSyncing(false);
    }
  };

  // Apply a server-updated order (after a payment fix) to the list + open modal.
  const applyOrderUpdate = (updated) => {
    if (!updated?.id) { fetchOrders(true); setSelectedOrder(null); return; }
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)));
    setSelectedOrder((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev));
  };

  const fetchOrders = async (quiet = false) => {
    try {
      if (!quiet) setIsLoading(true);
      const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/orders?limit=100`);
      if (!res) return;
      const data = await res.json();
      if (data.success) {
        setOrders(data.data || []);
      }
    } catch {
      toast.error('Failed to load orders');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  // Deep-link support (e.g. "View" from the admin Reviews page): ?orderId=
  // opens that order's detail modal directly, even if it's off the first page.
  useEffect(() => {
    const orderId = searchParams.get('orderId');
    if (!orderId) return;
    (async () => {
      try {
        const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/orders/${orderId}`);
        if (!res) return;
        const data = await res.json();
        if (data.success) setSelectedOrder(data.data);
        else toast.error('Order not found');
      } catch {
        toast.error('Failed to load order');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleExport = (format) => {
    if (format === 'excel' || format === 'csv') {
      const exportData = orders.map(o => ({
        OrderID: o.id,
        Channel: o.source === 'whatsapp' ? 'WhatsApp' : 'Website',
        Customer: o.customerInfo?.name,
        Phone: o.customerInfo?.phone || '',
        Email: o.customerInfo?.email,
        Address: o.customerInfo?.address || '',
        City: o.customerInfo?.city || '',
        State: o.customerInfo?.state || '',
        Pincode: o.customerInfo?.pincode || '',
        Delivery: `${o.deliveryMethod === 'fastest' ? 'Fastest' : 'Standard'} · ₹${o.deliveryFee ?? o.shipping ?? 0}`,
        Courier: o.shipment?.courierName || '',
        AWB: o.shipment?.awb || '',
        Amount: o.totalAmount,
        Payment: paymentLabel(o),
        Status: o.status,
        Items: (o.items || []).map(i => `${i.name}(${i.quantity})`).join(', '),
        Date: o.createdAt ? new Date(o.createdAt._seconds * 1000).toLocaleString() : 'N/A'
      }));
      
      import('../../lib/exportUtils').then(m => {
        if (format === 'excel') m.exportToExcel(exportData, 'Alimenture_Order_History');
        else m.exportToCSV(exportData, 'Alimenture_Order_History');
        toast.success(`Exporting as ${format.toUpperCase()}...`);
      });
    } else {
      toast.info("PDF Export is available via the Analytics Report.");
    }
    setIsExportModalOpen(false);
  };

  const handleUpdateStatus = async (newStatus) => {
    try {
      const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/orders/${selectedOrder.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      if (!res) return;
      if (res.ok) {
        setOrders(prev => prev.map(o => o.id === selectedOrder.id ? { ...o, status: newStatus } : o));
        toast.success(`Order ${selectedOrder.id} status updated to ${newStatus}`);
      } else {
        let msg = 'Failed to update status';
        try { const d = await res.json(); if (d?.error) msg = d.error; } catch { /* ignore */ }
        toast.error(msg);
      }
    } catch {
      toast.error('Network Error');
    }
    setSelectedOrder(null);
  };

  // Deleting (any status) is OTP-confirmed in DeleteOrdersDialog.
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [deleteTargets, setDeleteTargets] = useState(null); // orders queued for deletion
  const toggleSelected = (id) => setSelectedIds((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const handleOrdersDeleted = (ids) => {
    const gone = new Set(ids);
    setOrders((prev) => prev.filter((o) => !gone.has(o.id)));
    setSelectedIds(new Set());
    setDeleteTargets(null);
    if (selectedOrder && gone.has(selectedOrder.id)) setSelectedOrder(null);
  };

  const matchesStatus = (o) => {
    const s = String(o.status || '').toLowerCase();
    if (statusFilter === 'all') return true;
    if (statusFilter === 'unpaid') return isUnpaidOrder(o);
    return s === statusFilter;
  };
  const filteredOrders = orders.filter(o => matchesStatus(o) && (
    ([o.customerInfo?.name, o.customer, o.customerInfo?.phone, o.customerInfo?.email, o.customerInfo?.city, o.customerInfo?.pincode]
      .filter(Boolean).join(' ').toLowerCase().includes(searchQuery.toLowerCase())) ||
    (o.id.toLowerCase().includes(searchQuery.toLowerCase()))
  ));

  if (isLoading) {
    if (showSkeleton) return <div className="bg-transparent min-h-screen"><TableSkeleton /></div>;
    return <div className="min-h-screen bg-transparent"></div>;
  }

  return (
    <div className="bg-transparent min-h-screen">
      {/* HEADER SECTION */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between text-center sm:text-left gap-4 mb-6 sm:mb-8">
        <div>
          <h1 className="text-2xl sm:text-4xl font-bold text-gray-900 tracking-tight italic">Orders</h1>
          <p className="text-xs sm:text-sm text-gray-500 font-medium">Manage logistics and customer fulfillment</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 self-center sm:self-auto">
          <Button
            variant="outline"
            onClick={syncPayments}
            disabled={syncing}
            title="Check every unpaid order with Razorpay and confirm the ones that were paid"
            className="h-10 sm:h-12 px-4 sm:px-5 rounded-2xl font-bold text-xs sm:text-sm border-gray-200"
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${syncing ? 'animate-spin' : ''}`} /> {syncing ? 'Syncing…' : 'Sync Razorpay Payments'}
          </Button>
          <Button
            onClick={() => setIsExportModalOpen(true)}
            className="h-10 sm:h-12 px-4 sm:px-6 rounded-2xl bg-black hover:bg-zinc-800 !text-white font-bold shadow-lg transition-all active:scale-95 text-xs sm:text-sm"
          >
            <Download className="h-4 w-4 mr-2" /> Export History
          </Button>
        </div>
      </div>

      <Card className="border-0 shadow-2xl shadow-gray-200/40 rounded-2xl bg-white shadow-sm border-gray-200/60 transition-shadow duration-300 border border-gray-100 overflow-visible">
        <CardContent className="p-0">
          {/* SEARCH & FILTER BAR */}
          <div className="p-6 border-b border-gray-50 flex flex-wrap items-center gap-4">
            <div className="relative flex-1 min-w-[280px]">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
              <Input
                placeholder="Search orders..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-11 h-12 rounded-2xl border-gray-100 bg-gray-100 focus:bg-white shadow-sm border-gray-200/60 transition-shadow duration-300 border border-gray-100 focus:ring-2 focus:ring-gray-100"
              />
            </div>
            
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[180px] h-12 rounded-2xl border-gray-100 bg-gray-100 focus:ring-0 font-bold text-gray-500">
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4 text-gray-500" />
                  <SelectValue placeholder="All Orders" />
                </div>
              </SelectTrigger>
              <SelectContent className="rounded-2xl border-gray-100 shadow-2xl z-[100]">
                <SelectItem value="all" className="rounded-lg py-2.5 font-medium">All Statuses</SelectItem>
                <SelectItem value="unpaid" className="rounded-lg py-2.5 font-medium">Unpaid / Payment Issues</SelectItem>
                <SelectItem value="pending" className="rounded-lg py-2.5 font-medium">Placed</SelectItem>
                <SelectItem value="processing" className="rounded-lg py-2.5 font-medium">Processing</SelectItem>
                <SelectItem value="packed" className="rounded-lg py-2.5 font-medium">Packed</SelectItem>
                <SelectItem value="shipped" className="rounded-lg py-2.5 font-medium">Shipped</SelectItem>
                <SelectItem value="delivered" className="rounded-lg py-2.5 font-medium">Delivered</SelectItem>
                <SelectItem value="cancelled" className="rounded-lg py-2.5 font-medium">Cancelled</SelectItem>
                <SelectItem value="refunded" className="rounded-lg py-2.5 font-medium">Refunded</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Selection bar */}
          {filteredOrders.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 px-4 sm:px-6 py-3 border-b border-gray-50 text-sm">
              <label className="inline-flex items-center gap-2 font-bold text-gray-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-black"
                  checked={filteredOrders.length > 0 && filteredOrders.every((o) => selectedIds.has(o.id))}
                  onChange={(e) => setSelectedIds(e.target.checked ? new Set(filteredOrders.map((o) => o.id)) : new Set())}
                />
                {selectedIds.size > 0 ? `${selectedIds.size} selected` : `Select all ${filteredOrders.length}`}
              </label>
              {selectedIds.size > 0 && (
                <>
                  <button type="button" onClick={() => setSelectedIds(new Set())} className="h-9 px-3 rounded-xl text-gray-500 font-bold hover:bg-gray-100">Clear</button>
                  <button
                    type="button"
                    onClick={() => setDeleteTargets(orders.filter((o) => selectedIds.has(o.id)))}
                    className="ml-auto h-9 px-4 rounded-xl bg-red-600 text-white font-bold inline-flex items-center gap-2 hover:bg-red-700"
                  >
                    <Trash2 className="h-4 w-4" /> Delete selected
                  </button>
                </>
              )}
            </div>
          )}

          {/* Mobile Card List View (< 768px) */}
          <div className="block md:hidden divide-y divide-gray-100">
            {filteredOrders.map((order) => (
              <div key={order.id} className={`p-4 space-y-3 ${selectedIds.has(order.id) ? 'bg-red-50/40' : 'bg-white'}`}>
                <div className="flex items-start justify-between gap-3">
                  <input type="checkbox" aria-label={`Select order ${order.id}`} className="mt-1 h-4 w-4 accent-black shrink-0" checked={selectedIds.has(order.id)} onChange={() => toggleSelected(order.id)} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-gray-900 leading-tight truncate">{order.customerInfo?.name || order.customer || 'Unknown'}<WaBadge order={order} /></p>
                    {(order.customerInfo?.phone || order.customerInfo?.city) && (
                      <p className="text-[11px] font-medium text-gray-500 mt-0.5 truncate">
                        {[order.customerInfo?.phone, cityLine(order.customerInfo)].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    <p className="text-[9.5px] font-bold text-[#E83D6E] uppercase tracking-wider mt-0.5 truncate max-w-[160px]">{order.id}</p>
                  </div>
                  <div className="shrink-0 pt-0.5">
                    <div className="flex flex-col items-end gap-1">
                      <StatusBadge status={order.status} />
                      <ShipmentIssueBadge order={order} />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div>
                    <p className="text-xs text-gray-500 font-bold">
                      {order.items?.length || order.items || 0} Items
                      <span className={`ml-2 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider ${
                        order.customerInfo?.paymentMethod === 'cod'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}>{paymentTag(order)}</span>
                    </p>
                    <p className="text-base font-bold text-gray-900">₹{order.totalAmount || order.total || 0}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 px-3 rounded-xl font-bold text-xs"
                    onClick={() => setSelectedOrder(order)}
                  >
                    View Details <ChevronRight className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table View (>= 768px) */}
          <div className="hidden md:block overflow-x-auto">
            <Table>
              <TableHeader className="bg-gray-50">
                <TableRow className="border-0">
                  <TableHead className="h-14 w-12 pl-6">
                    <input
                      type="checkbox"
                      aria-label="Select all orders"
                      className="h-4 w-4 accent-black"
                      checked={filteredOrders.length > 0 && filteredOrders.every((o) => selectedIds.has(o.id))}
                      onChange={(e) => setSelectedIds(e.target.checked ? new Set(filteredOrders.map((o) => o.id)) : new Set())}
                    />
                  </TableHead>
                  <TableHead className="h-14 text-[11px] font-bold uppercase text-gray-500 tracking-[0.2em] pl-2">Recipient</TableHead>
                  <TableHead className="h-14 text-[11px] font-bold uppercase text-gray-500 tracking-[0.2em]">Summary</TableHead>
                  <TableHead className="h-14 text-[11px] font-bold uppercase text-gray-500 tracking-[0.2em]">Logistics</TableHead>
                  <TableHead className="h-14 text-[11px] font-bold uppercase text-gray-500 tracking-[0.2em] text-right pr-8">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <AnimatePresence mode="popLayout">
                  {filteredOrders.map((order) => (
                    <motion.tr 
                      layout initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                      key={order.id} 
                      className={`border-b border-gray-50 last:border-0 hover:bg-gray-50/20 group transition-colors ${selectedIds.has(order.id) ? 'bg-red-50/40' : ''}`}
                    >
                      <TableCell className="py-6 pl-6 w-12 align-top">
                        <input type="checkbox" aria-label={`Select order ${order.id}`} className="mt-1 h-4 w-4 accent-black" checked={selectedIds.has(order.id)} onChange={() => toggleSelected(order.id)} />
                      </TableCell>
                      <TableCell className="py-6 pl-2">
                        <div>
                          <p className="text-base font-bold text-gray-900 leading-tight">{order.customerInfo?.name || order.customer || 'Unknown'}<WaBadge order={order} /></p>
                          {order.customerInfo?.phone && <p className="text-xs font-semibold text-gray-600 mt-1">{order.customerInfo.phone}</p>}
                          {order.customerInfo?.address && (
                            <p className="text-[11px] font-medium text-gray-500 mt-0.5 max-w-[260px] truncate" title={fullAddress(order.customerInfo)}>
                              {fullAddress(order.customerInfo)}
                            </p>
                          )}
                          <p className="text-[10px] font-bold text-[#E83D6E] uppercase tracking-wider mt-1">{order.id}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-0.5">
                          <p className="text-sm font-bold text-gray-700">{order.items?.length || order.items || 0} Items</p>
                          <p className="text-lg font-bold text-gray-900 tracking-tight">₹{order.totalAmount || order.total || 0}</p>
                          <span className={`inline-block mt-1 px-2 py-0.5 rounded-lg text-[9px] font-bold uppercase tracking-wider ${
                            order.customerInfo?.paymentMethod === 'cod'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}>{paymentTag(order)}</span>
                        </div>
                      </TableCell>
                      <TableCell><div className="flex flex-wrap items-center gap-1.5"><StatusBadge status={order.status} /><ShipmentIssueBadge order={order} /></div></TableCell>
                      <TableCell className="text-right pr-8">
                        <Button
                          variant="ghost"
                          className="h-11 px-5 rounded-xl font-bold text-xs text-gray-500 hover:text-black hover:bg-white shadow-sm border-gray-200/60 transition-shadow duration-300 border border-gray-100 border border-transparent hover:border-gray-100 shadow-sm transition-all"
                          onClick={() => setSelectedOrder(order)}
                        >
                          View Details <ChevronRight className="h-4 w-4 ml-2 opacity-0 group-hover:opacity-100 transition-all -translate-x-2 group-hover:translate-x-0" />
                        </Button>
                      </TableCell>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* --- EXPORT MODAL --- */}
      <Dialog open={isExportModalOpen} onOpenChange={setIsExportModalOpen}>
        <DialogContent className="max-w-md rounded-2xl p-10 border-0 shadow-2xl bg-white shadow-sm border-gray-200/60 transition-shadow duration-300 border border-gray-100">
          <DialogHeader className="space-y-3">
            <DialogTitle className="text-3xl font-bold italic tracking-tighter">Export History.</DialogTitle>
            <DialogDescription className="text-gray-500 font-medium">Select your preferred format and time range.</DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-4 my-6">
            <button onClick={() => handleExport('excel')} className="flex flex-col items-center justify-center p-6 rounded-3xl bg-emerald-50 border border-emerald-100 group hover:bg-emerald-100 transition-all">
              <FileSpreadsheet className="h-10 w-10 text-emerald-600 mb-3 group-hover:scale-110 transition-transform" />
              <span className="text-sm font-bold text-emerald-900 uppercase tracking-wider">Excel</span>
            </button>
            <button onClick={() => handleExport('pdf')} className="flex flex-col items-center justify-center p-6 rounded-3xl bg-red-50 border border-red-100 group hover:bg-red-100 transition-all">
              <FileText className="h-10 w-10 text-red-600 mb-3 group-hover:scale-110 transition-transform" />
              <span className="text-sm font-bold text-red-900 uppercase tracking-wider">PDF Report</span>
            </button>
          </div>

          <div className="space-y-4">
            <Label className="text-[10px] font-bold uppercase text-gray-500 tracking-wider ml-1">Time Range</Label>
            <Select defaultValue="30days">
              <SelectTrigger className="h-14 rounded-2xl bg-gray-50 border-gray-100 focus:ring-0 font-bold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-2xl z-[110]">
                <SelectItem value="today">Today's Orders</SelectItem>
                <SelectItem value="7days">Last 7 Days</SelectItem>
                <SelectItem value="30days">Last 30 Days</SelectItem>
                <SelectItem value="all">Full History</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="mt-8">
            <Button variant="ghost" onClick={() => setIsExportModalOpen(false)} className="h-12 rounded-xl font-bold text-gray-500">Cancel</Button>
            <Button className="h-12 px-8 rounded-xl bg-black !text-white font-bold shadow-lg flex-1">Prepare Download</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* --- VIEW DETAILS MODAL --- */}
      <Dialog open={!!selectedOrder} onOpenChange={() => setSelectedOrder(null)}>
        <DialogContent className="max-w-lg rounded-2xl p-4 sm:p-8 border-0 shadow-2xl bg-white dark:bg-[#1A1021] text-gray-900 dark:text-gray-100 border border-gray-100 dark:border-white/10 overflow-y-auto max-h-[90vh] w-[95vw]">
          <DialogHeader className="mb-4 sm:mb-6">
            <div className="flex items-center gap-3 mb-1 sm:mb-2">
              <Package className="h-5 w-5 sm:h-6 sm:w-6 text-[#E83D6E]" />
              <DialogTitle className="text-xl sm:text-3xl font-bold italic tracking-tighter">Order Context.</DialogTitle>
            </div>
            <DialogDescription className="font-medium text-xs sm:text-sm text-gray-500 dark:text-gray-400">Manage individual fulfillment details and status updates.</DialogDescription>
          </DialogHeader>

          {selectedOrder && (
            <div className="space-y-6 sm:space-y-8">
              {/* ORDER SUMMARY CARD */}
              <div className="p-4 sm:p-6 rounded-2xl sm:rounded-2xl bg-gray-50 dark:bg-[#24162E] border border-gray-100 dark:border-white/10 relative overflow-hidden">
                <div className="grid grid-cols-2 gap-4 sm:gap-6 relative z-10">
                  <div className="space-y-1 min-w-0">
                    <Label className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 tracking-wider">Recipient</Label>
                    <p className="text-base sm:text-xl font-bold text-gray-900 dark:text-gray-100 truncate">{selectedOrder.customerInfo?.name || selectedOrder.customer || 'Unknown'}<WaBadge order={selectedOrder} /></p>
                  </div>
                  <div className="text-right space-y-1 min-w-0">
                    <Label className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 tracking-wider">Tracking ID</Label>
                    <p className="text-xs sm:text-sm font-bold text-[#E83D6E] truncate">{selectedOrder.id}</p>
                  </div>
                  <div className="pt-3 sm:pt-4 border-t border-gray-200/50 dark:border-white/10">
                    <Label className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 tracking-wider">Value</Label>
                    <p className="text-lg sm:text-2xl font-bold text-gray-900 dark:text-gray-100">₹{selectedOrder.totalAmount || selectedOrder.total || 0}</p>
                  </div>
                  <div className="pt-3 sm:pt-4 border-t border-gray-200/50 dark:border-white/10 text-right">
                    <Label className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 tracking-wider">Items Count</Label>
                    <p className="text-xs sm:text-sm font-bold text-gray-700 dark:text-gray-300">{selectedOrder.items?.length || selectedOrder.items || 0} Units</p>
                  </div>
                  <div className="col-span-2 pt-3 sm:pt-4 border-t border-gray-200/50 dark:border-white/10 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Label className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 tracking-wider">Payment</Label>
                      <p className="text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100 truncate">{paymentLabel(selectedOrder)}</p>
                    </div>
                    <Badge
                      variant="outline"
                      className={`shrink-0 px-2.5 py-1 rounded-xl border font-bold text-[9.5px] uppercase tracking-wider shadow-none ${
                        selectedOrder.customerInfo?.paymentMethod === 'cod'
                          ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-900'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-900'
                      }`}
                    >
                      {paymentTag(selectedOrder)}
                    </Badge>
                  </div>

                  <div className="col-span-2 pt-3 sm:pt-4 border-t border-gray-200/50 dark:border-white/10 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Label className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 tracking-wider">Delivery</Label>
                      <p className="text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100 truncate">
                        {selectedOrder.deliveryMethod === 'fastest' ? 'Fastest' : 'Standard'}
                        {selectedOrder.deliveryPincode ? ` · ${selectedOrder.deliveryPincode}` : ''}
                        {selectedOrder.deliveryEstimate ? ` · ${selectedOrder.deliveryEstimate}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-bold text-gray-900 dark:text-gray-100">
                      {(selectedOrder.deliveryFee ?? selectedOrder.shipping ?? 0) === 0 ? 'Free' : `₹${selectedOrder.deliveryFee ?? selectedOrder.shipping}`}
                    </span>
                  </div>
                </div>
              </div>

              {/* CUSTOMER */}
              <div className="space-y-3 sm:space-y-4">
                <Label className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 tracking-wider ml-1">Customer</Label>
                <CustomerContact order={selectedOrder} />
              </div>

              {/* PAYMENT — unpaid orders get the resolve tools; paid ones show the record */}
              {isUnpaidOrder(selectedOrder) ? (
                <div className="space-y-3 sm:space-y-4">
                  <Label className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 tracking-wider ml-1">Payment</Label>
                  <PaymentResolvePanel key={selectedOrder.id} order={selectedOrder} onResolved={applyOrderUpdate} />
                </div>
              ) : (
                <PaymentRecord order={selectedOrder} />
              )}

              {/* STATUS UPDATE SECTION — only for paid orders that are being fulfilled
                  (an unpaid order used to look "Placed" here because unknown statuses fell back to step 1) */}
              {!isUnpaidOrder(selectedOrder) && !['cancelled', 'refunded'].includes(String(selectedOrder.status || '').toLowerCase()) && (
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between ml-1">
                  <Label className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 tracking-wider">Fulfillment Progress</Label>
                  <Badge variant="secondary" className="text-[9px] font-bold bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-gray-300">REAL-TIME</Badge>
                </div>
                
                <div className="bg-gray-50 dark:bg-[#1A1021] rounded-2xl p-5 sm:p-8 border border-gray-100 dark:border-white/10">
                  <div className="flex justify-between items-center relative">
                    <div className="absolute top-3 sm:top-4 left-4 right-4 h-1 bg-gray-200 dark:bg-zinc-800 z-0 rounded-full" />
                    
                    {[
                      { id: 'pending', label: 'Placed' },
                      { id: 'processing', label: 'Processing' },
                      { id: 'packed', label: 'Packed' },
                      { id: 'shipped', label: 'Shipped' },
                      { id: 'out_for_delivery', label: 'Out for Delivery' },
                      { id: 'delivered', label: 'Delivered' }
                    ].map((step, index, arr) => {
                      const allStatuses = arr.map(s => s.id);
                      // Fallback to 0 if status is unknown
                      let currentIdx = allStatuses.indexOf((selectedOrder.status || 'pending').toLowerCase());
                      if (currentIdx === -1) currentIdx = 0;
                      
                      const isCompleted = index <= currentIdx;
                      const isActive = index === currentIdx;
                      
                      return (
                        <div 
                          key={step.id} 
                          className="relative z-10 flex flex-col items-center gap-2 group cursor-pointer" 
                          onClick={() => handleUpdateStatus(step.id)}
                        >
                           <div className={`h-6 w-6 sm:h-8 sm:w-8 rounded-full flex items-center justify-center font-bold text-[10px] sm:text-xs transition-all shadow-sm
                              ${isActive ? 'bg-black dark:bg-white text-white dark:text-black ring-4 ring-black/10 dark:ring-white/10 scale-110' : 
                                isCompleted ? 'bg-gray-900 dark:bg-gray-300 text-white dark:text-black' : 'bg-white dark:bg-[#24162E] border-2 border-gray-200 dark:border-white/10 text-gray-400 group-hover:border-gray-400'}
                           `}>
                              {isCompleted && !isActive ? <Check className="h-3 w-3 sm:h-4 sm:w-4" /> : index + 1}
                           </div>
                           <span className={`text-[8px] sm:text-[9px] font-bold uppercase tracking-wider absolute top-8 sm:top-11 whitespace-nowrap transition-colors
                             ${isActive ? 'text-black dark:text-white' : isCompleted ? 'text-gray-700 dark:text-gray-300' : 'text-gray-400'}
                           `}>
                             {step.label}
                           </span>
                        </div>
                      )
                    })}
                  </div>
                  <div className="h-6 sm:h-8"></div>
                </div>
              </div>
              )}

              {/* ITEMS LIST */}
              <div className="space-y-3 sm:space-y-4">
                <Label className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 tracking-wider ml-1">Purchased Items</Label>
                <div className="space-y-2.5 sm:space-y-3">
                  {(selectedOrder.items || []).map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between p-3 sm:p-4 bg-gray-50 dark:bg-[#24162E] rounded-2xl border border-gray-100 dark:border-white/10">
                      <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                        <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-xl bg-white dark:bg-[#1A1021] border border-gray-100 dark:border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                          {item.image && <img src={item.image} className="h-full w-full object-cover" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-gray-900 dark:text-gray-100 text-xs sm:text-sm truncate">{item.name || item.title}</p>
                          <p className="text-[9.5px] font-bold text-[#E83D6E] uppercase tracking-wider">{item.selectedWeight} × {item.quantity}</p>
                        </div>
                      </div>
                      <p className="font-bold text-gray-900 dark:text-gray-100 text-xs sm:text-sm shrink-0 ml-2">₹{item.price * item.quantity}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* SHIPROCKET */}
              <ShiprocketPanel
                isAdmin
                order={selectedOrder}
                onOrderUpdated={(patch) => {
                  setSelectedOrder(prev => (prev ? { ...prev, ...patch } : prev));
                  setOrders(prev => prev.map(o => o.id === selectedOrder.id ? { ...o, ...patch } : o));
                }}
              />

              {/* SHIPPING DETAILS */}
              <div className="space-y-3 sm:space-y-4">
                <Label className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 tracking-wider ml-1">Shipping Logistics</Label>
                <div className="p-4 sm:p-5 bg-white dark:bg-[#24162E] border border-gray-100 dark:border-white/10 rounded-2xl flex items-start gap-3 sm:gap-4">
                  <div className="p-2.5 sm:p-3 bg-gray-50 dark:bg-[#1A1021] rounded-xl text-gray-500 dark:text-gray-400 shrink-0">
                    <MapPin className="h-4 w-4 sm:h-5 sm:w-5" />
                  </div>
                  <div className="space-y-1 min-w-0 flex-1">
                    <p className="font-bold text-gray-900 dark:text-gray-100 text-xs sm:text-sm leading-snug">
                      {selectedOrder.customerInfo?.address}
                    </p>
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                      {selectedOrder.customerInfo?.city}, {selectedOrder.customerInfo?.state} - {selectedOrder.customerInfo?.pincode}
                    </p>
                    <p className="text-[9.5px] font-bold text-emerald-500 uppercase tracking-wider mt-1.5">Verified Destination</p>
                    
                    {selectedOrder.customerInfo?.coords && (
                      <div className="mt-4 space-y-2">
                        <div className="w-full h-36 sm:h-40 rounded-2xl overflow-hidden border border-gray-100 dark:border-white/10 relative group/admin-map">
                          <iframe 
                            width="100%" 
                            height="100%" 
                            frameBorder="0" 
                            style={{ border: 0 }}
                            src={`https://maps.google.com/maps?q=${selectedOrder.customerInfo.coords.lat},${selectedOrder.customerInfo.coords.lng}&z=15&output=embed`}
                            allowFullScreen
                          ></iframe>
                          <div 
                            className="absolute inset-0 bg-black/0 group-hover/admin-map:bg-black/5 transition-colors cursor-pointer"
                            onClick={() => {
                              const info = selectedOrder.customerInfo;
                              window.open(`https://www.google.com/maps/search/?api=1&query=${info.coords.lat},${info.coords.lng}`, '_blank');
                            }}
                          />
                        </div>
                        <p className="text-[9.5px] font-bold text-gray-500 dark:text-gray-400 italic">Click map for turn-by-turn navigation</p>
                      </div>
                    )}

                    {!selectedOrder.customerInfo?.coords && (
                      <Button 
                        onClick={() => {
                          const info = selectedOrder.customerInfo;
                          const query = encodeURIComponent(`${info.address}, ${info.city}, ${info.state} ${info.pincode}`);
                          window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank');
                        }}
                        className="mt-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 border-0 rounded-xl font-bold h-9 px-3.5 text-xs"
                      >
                        🚀 Open Address in Maps
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <DialogFooter className="gap-3">
                <Button
                  variant="ghost"
                  onClick={() => setDeleteTargets([selectedOrder])}
                  className="h-14 rounded-2xl font-bold flex-1 gap-2 text-red-500 hover:bg-red-50"
                  title="Permanently delete this order (confirmed with an emailed code)"
                >
                  <Trash2 className="h-4 w-4" /> Delete order
                </Button>
                <Button 
                  variant="ghost" 
                  className="h-14 rounded-2xl font-bold text-gray-500 flex-1"
                  onClick={() => setSelectedOrder(null)}
                >
                  Cancel
                </Button>
                <Button 
                  className="h-14 px-8 rounded-2xl bg-black !text-white font-bold shadow-xl flex-[2] active:scale-95 transition-all"
                  onClick={() => setSelectedOrder(null)}
                >
                  Confirm Changes
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {deleteTargets && (
        <DeleteOrdersDialog orders={deleteTargets} onClose={() => setDeleteTargets(null)} onDeleted={handleOrdersDeleted} />
      )}
    </div>
  );
}