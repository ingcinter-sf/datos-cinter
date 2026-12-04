import React, { useRef, useState, useMemo } from 'react';
import {
  FolderSync,
  FolderPlus,
  FolderOpen,
  FileSpreadsheet,
  Printer,
  BarChart3,
  Trash2,
  Plus,
  Search,
  CheckCircle2,
  Sparkles,
  Wrench,
  Ruler,
  Package,
  RefreshCw,
  AlertCircle,
  X,
  FolderTree,
  Clock,
  Pencil,
  Check,
  ImagePlus,
  ChevronDown,
  ChevronUp,
  ArrowUpDown
} from 'lucide-react';
import { ObraProject, FolderSyncResult } from '../types';
import { groupDirectoryInputFiles, scanDroppedItems, readImageFileAsDataUrl, ScannedObraFolder } from '../utils/folderScanner';

interface ObrasHomeProps {
  obras: ObraProject[];
  activeObraId: string | null;
  onSelectObra: (obraId: string, targetTab?: 'csv' | 'print' | 'analytics') => void;
  onCreateManualObra: (name: string) => void;
  onDeleteObra: (obraId: string) => void;
  onToggleObraStatus: (obraId: string) => void;
  onRenameObra: (obraId: string, newName: string) => void;
  onUpdateObraLogo: (obraId: string, logoDataUrl: string | undefined) => void;
  onOpenGlobalSummary: () => void;
  onSyncFolders: (scannedFolders: ScannedObraFolder[]) => Promise<FolderSyncResult>;
  onLoadSampleAsObra: (type: 'vmc' | 'n29000') => void;
  lastSyncResult: FolderSyncResult | null;
  onDismissSyncResult: () => void;
  recentlyChangedMap: Record<string, 'created' | 'updated'>;
  lastFolderSyncAt?: string | null;
  theme: 'light' | 'dark';
}

export const ObrasHome: React.FC<ObrasHomeProps> = ({
  obras,
  activeObraId,
  onSelectObra,
  onCreateManualObra,
  onDeleteObra,
  onToggleObraStatus,
  onRenameObra,
  onUpdateObraLogo,
  onOpenGlobalSummary,
  onSyncFolders,
  onLoadSampleAsObra,
  lastSyncResult,
  onDismissSyncResult,
  recentlyChangedMap,
  lastFolderSyncAt,
  theme,
}) => {
  const isLight = theme === 'light';
  const dirInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const formattedLastSync = useMemo(() => {
    if (!lastFolderSyncAt) return 'Sin sincronizar aún desde carpeta';
    const d = new Date(lastFolderSyncAt);
    if (isNaN(d.getTime())) return 'Sin sincronizar aún desde carpeta';
    const now = new Date();
    const isToday =
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();
    const timeStr = d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
    if (isToday) return `Hoy ${timeStr}`;
    const dateStr = d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' });
    return `${dateStr} ${timeStr}`;
  }, [lastFolderSyncAt]);

  const [isDragging, setIsDragging] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isSyncBannerCollapsed, setIsSyncBannerCollapsed] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'en_curso' | 'terminada'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'updatedAt' | 'holes' | 'meters'>('name');
  const [showNewObraInput, setShowNewObraInput] = useState(false);
  const [newObraName, setNewObraName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingObraId, setEditingObraId] = useState<string | null>(null);
  const [editingObraName, setEditingObraName] = useState('');
  const [pendingLogoObraId, setPendingLogoObraId] = useState<string | null>(null);

  const handleDirectorySelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsSyncing(true);
    setSyncError(null);
    try {
      const grouped = groupDirectoryInputFiles(files);
      if (grouped.length === 0) {
        setSyncError('No se encontraron archivos CSV, TXT o Excel (.xlsx/.xls) dentro de la carpeta seleccionada.');
      } else {
        await onSyncFolders(grouped);
      }
    } catch (err) {
      console.error('Error sincronizando carpeta:', err);
      setSyncError('Ocurrió un error al leer los archivos de la carpeta seleccionada.');
    } finally {
      setIsSyncing(false);
      if (dirInputRef.current) {
        dirInputRef.current.value = '';
      }
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    setIsSyncing(true);
    setSyncError(null);

    try {
      const scanned = await scanDroppedItems(e.dataTransfer);
      if (scanned.length === 0) {
        setSyncError('No se detectaron carpetas de obra ni archivos CSV/Excel válidos al soltar.');
      } else {
        await onSyncFolders(scanned);
      }
    } catch (err) {
      console.error('Error al procesar carpeta arrastrada:', err);
      setSyncError('No se pudo leer la carpeta arrastrada. Prueba usando el botón "Actualizar desde carpeta".');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCreateManual = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newObraName.trim();
    if (!trimmed) return;
    onCreateManualObra(trimmed);
    setNewObraName('');
    setShowNewObraInput(false);
  };

  const handleLogoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = pendingLogoObraId;
    if (logoInputRef.current) {
      logoInputRef.current.value = '';
    }
    setPendingLogoObraId(null);
    if (!file || !targetId) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      onUpdateObraLogo(targetId, dataUrl);
    } catch (err) {
      console.error('Error leyendo imagen de logo de obra:', err);
    }
  };

  const handleSaveRename = (obraId: string) => {
    const trimmed = editingObraName.trim();
    if (trimmed) {
      onRenameObra(obraId, trimmed);
    }
    setEditingObraId(null);
    setEditingObraName('');
  };

  const getObraMetrics = (obra: ObraProject) => {
    const partsCount = obra.parts.reduce((s, p) => s + p.quantity, 0);
    const holesCount = obra.parts.reduce((s, p) => s + p.totalHolesAllPieces, 0);
    let meters = 0;
    for (const p of obra.parts) {
      for (const h of p.holes) {
        meters += (h.countPerPiece * p.quantity * (h.thickness || p.thickness)) / 1000;
      }
    }
    return {
      partsCount,
      holesCount,
      roundedMeters: Math.round(meters * 100) / 100,
    };
  };

  const statusCounts = useMemo(() => {
    let enCurso = 0;
    let terminada = 0;
    for (const o of obras) {
      if (o.status === 'terminada') terminada += 1;
      else enCurso += 1;
    }
    return { all: obras.length, enCurso, terminada };
  }, [obras]);

  const filteredObras = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = obras.filter(o => {
      const st = o.status === 'terminada' ? 'terminada' : 'en_curso';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        (o.folderName && o.folderName.toLowerCase().includes(q)) ||
        o.loadedFiles.some(f => f.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'updatedAt') {
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
      if (sortBy === 'holes') {
        const holesDiff = getObraMetrics(b).holesCount - getObraMetrics(a).holesCount;
        if (holesDiff !== 0) return holesDiff;
      }
      if (sortBy === 'meters') {
        const metersDiff = getObraMetrics(b).roundedMeters - getObraMetrics(a).roundedMeters;
        if (metersDiff !== 0) return metersDiff;
      }
      return a.name.localeCompare(b.name, undefined, { numeric: true });
    });
  }, [obras, searchQuery, statusFilter, sortBy]);

  // Global stats across all obras
  const globalStats = useMemo(() => {
    let totalParts = 0;
    let totalHoles = 0;
    let totalMeters = 0;

    for (const obra of obras) {
      for (const p of obra.parts) {
        totalParts += p.quantity;
        totalHoles += p.totalHolesAllPieces;
        for (const h of p.holes) {
          const th = h.thickness || p.thickness;
          totalMeters += (h.countPerPiece * p.quantity * th) / 1000;
        }
      }
    }

    return {
      totalObras: obras.length,
      totalParts,
      totalHoles,
      totalMeters: Math.round(totalMeters * 100) / 100,
    };
  }, [obras]);

  return (
    <div className="space-y-6 pb-10">
      {/* Hidden Directory Input */}
      <input
        ref={dirInputRef}
        type="file"
        multiple
        {...({ webkitdirectory: '', directory: '' } as any)}
        onChange={handleDirectorySelect}
        className="hidden"
      />

      {/* Hidden Obra Logo Image Input */}
      <input
        ref={logoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        onChange={handleLogoFileSelected}
        className="hidden"
      />

      {/* Top Header & Folder Sync Dropzone (collapsible slim bar when obras exist, expanded when empty) */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-2xl transition-all ${
          obras.length === 0 ? 'border-2 border-dashed p-6' : isSyncBannerCollapsed ? 'border px-4 py-2.5' : 'border px-4 py-3.5'
        } ${
          isDragging
            ? isLight
              ? 'border-2 border-dashed border-blue-600 bg-blue-50/90 shadow-lg scale-[1.005]'
              : 'border-2 border-dashed border-amber-400 bg-amber-500/10 shadow-lg scale-[1.005]'
            : isLight
            ? 'border-slate-200 bg-white shadow-sm'
            : 'border-slate-700/80 bg-slate-900/95 shadow-md'
        }`}
      >
        {obras.length === 0 ? (
          <>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span
                    className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-md ${
                      isLight ? 'bg-blue-600 text-white' : 'bg-amber-500 text-slate-950'
                    }`}
                  >
                    Inicio · Gestión por Carpetas
                  </span>
                  <h1 className={`text-xl sm:text-2xl font-black tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    Portal de Obras — Carpeta Calculadora
                  </h1>
                </div>
                <p className={`text-xs sm:text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  Organiza tus obras en subcarpetas dentro de <strong className="font-mono">CALCULADORA/</strong> (ej.{' '}
                  <span className="font-mono font-semibold">MASA</span>, <span className="font-mono font-semibold">PAE</span>).
                  Al presionar <strong>Actualizar desde Carpeta</strong> o arrastrar tu carpeta aquí,
                  se actualizan los CSV nuevos y <strong>se crean tarjetas automáticamente para las carpetas nuevas</strong>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={() => dirInputRef.current?.click()}
                  className={`px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-60 ${
                    isLight
                      ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/20'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/20'
                  }`}
                >
                  {isSyncing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FolderSync className="w-4 h-4" />}
                  <span>{isSyncing ? 'Leyendo carpetas...' : 'Actualizar desde Carpeta'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowNewObraInput(prev => !prev)}
                  className={`px-3.5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm border flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-800'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  <span>Nueva Obra Manual</span>
                </button>
              </div>
            </div>

            <div
              className={`mt-4 pt-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                isLight ? 'border-slate-100 text-slate-600' : 'border-slate-800 text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <FolderTree className={`w-4 h-4 shrink-0 ${isLight ? 'text-blue-600' : 'text-amber-400'}`} />
                <span>
                  Tip: También puedes <strong>arrastrar y soltar</strong> la carpeta <span className="font-mono font-bold">CALCULADORA</span> entera directamente sobre este recuadro.
                </span>
              </div>
            </div>
          </>
        ) : (
          <div>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  isLight ? 'bg-blue-50 text-blue-600 border border-blue-200' : 'bg-amber-500/15 text-amber-400 border border-amber-500/40'
                }`}>
                  <FolderTree className="w-4 h-4" />
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className={`text-sm sm:text-base font-black tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    Portal de Obras
                  </h1>
                  <span className={`font-mono text-[11px] px-2 py-0.5 rounded-md border ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 text-slate-700'
                      : 'bg-slate-950 border-slate-700 text-slate-200'
                  }`}>
                    <strong>{globalStats.totalObras}</strong> obras · <strong>{globalStats.totalParts.toLocaleString()}</strong> pzas · <strong>{globalStats.totalMeters} m</strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={() => dirInputRef.current?.click()}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-xs transition-all cursor-pointer disabled:opacity-60 ${
                    isLight
                      ? 'bg-blue-600 hover:bg-blue-700 text-white'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  }`}
                >
                  {isSyncing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FolderSync className="w-3.5 h-3.5" />}
                  <span>{isSyncing ? 'Leyendo...' : 'Actualizar desde Carpeta'}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenGlobalSummary}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs border flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800'
                      : 'bg-emerald-950/60 hover:bg-emerald-900/70 border-emerald-700 text-emerald-300'
                  }`}
                  title="Generar resumen consolidado de perforaciones, metros, diámetro y espesor más usado entre todas las obras"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Resumen General</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowNewObraInput(prev => !prev)}
                  className={`px-3 py-1.5 rounded-xl font-semibold text-xs border flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-800'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nueva Obra</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsSyncBannerCollapsed(prev => !prev)}
                  className={`px-2.5 py-1.5 rounded-xl font-semibold text-[11px] border flex items-center gap-1 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-600'
                      : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                  title={isSyncBannerCollapsed ? 'Mostrar opciones e historial de carpeta' : 'Minimizar panel de carpeta'}
                >
                  {isSyncBannerCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{isSyncBannerCollapsed ? 'Carpeta' : 'Minimizar'}</span>
                </button>
              </div>
            </div>

            {(!isSyncBannerCollapsed || isDragging) && (
              <div className={`mt-2.5 pt-2.5 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                isLight ? 'border-slate-100 text-slate-600' : 'border-slate-800 text-slate-300'
              }`}>
                <span>
                  Arrastra tu carpeta <strong className="font-mono">CALCULADORA</strong> directamente sobre esta barra para actualizar obras existentes y sumar carpetas nuevas.
                </span>
                <div className={`text-[11px] flex items-center gap-1.5 shrink-0 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  <Clock className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-blue-600' : 'text-amber-400'}`} />
                  <span>
                    Última sinc.:{' '}
                    <strong className={`font-mono ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {formattedLastSync}
                    </strong>
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Inline New Manual Obra Form */}
        {showNewObraInput && (
          <form
            onSubmit={handleCreateManual}
            className={`mt-3 p-3 rounded-xl border flex flex-col sm:flex-row items-stretch sm:items-center gap-2 ${
              isLight ? 'bg-blue-50/70 border-blue-200' : 'bg-slate-950 border-slate-800'
            }`}
          >
            <input
              type="text"
              value={newObraName}
              onChange={(e) => setNewObraName(e.target.value)}
              placeholder="Nombre de la nueva obra (ej. NAVE_SUR, MASA_2)..."
              autoFocus
              className={`flex-1 px-3 py-2 rounded-lg border text-xs sm:text-sm font-medium outline-none ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                  : 'bg-slate-900 border-slate-700 text-white focus:border-amber-400'
              }`}
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  isLight ? 'bg-blue-600 hover:bg-blue-700 text-white' : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                }`}
              >
                Crear Tarjeta
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowNewObraInput(false);
                  setNewObraName('');
                }}
                className={`px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  isLight ? 'bg-white border border-slate-300 text-slate-700' : 'bg-slate-800 text-slate-300'
                }`}
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Error Message Banner */}
      {syncError && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-xs sm:text-sm ${
            isLight
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-950/50 border-rose-800 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{syncError}</span>
          </div>
          <button onClick={() => setSyncError(null)} className="p-1 rounded hover:bg-black/10 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sync Result Summary Banner */}
      {lastSyncResult && (
        <div
          className={`p-4 rounded-xl border flex items-start sm:items-center justify-between gap-3 text-xs sm:text-sm ${
            isLight
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-emerald-950/40 border-emerald-800 text-emerald-200'
          }`}
        >
          <div className="flex items-start sm:items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
            <div className="space-y-0.5">
              <div className="font-bold">
                Actualización completada ({lastSyncResult.totalFilesProcessed} archivos procesados)
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs opacity-90">
                {lastSyncResult.createdNames.length > 0 && (
                  <span>
                    ✨ <strong>Nuevas tarjetas creadas ({lastSyncResult.createdNames.length}):</strong>{' '}
                    {lastSyncResult.createdNames.join(', ')}
                  </span>
                )}
                {lastSyncResult.updatedNames.length > 0 && (
                  <span>
                    🔄 <strong>Obras actualizadas ({lastSyncResult.updatedNames.length}):</strong>{' '}
                    {lastSyncResult.updatedNames.join(', ')}
                  </span>
                )}
                {lastSyncResult.skippedEmptyFolders.length > 0 && (
                  <span>
                    📁 Carpetas sin CSV: {lastSyncResult.skippedEmptyFolders.join(', ')}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            onClick={onDismissSyncResult}
            className="p-1 rounded hover:bg-black/10 cursor-pointer shrink-0"
            title="Cerrar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search, Sort & Filter Bar (if > 0 obras) */}
      {obras.length > 0 && (
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className={`text-sm sm:text-base font-black uppercase tracking-wide flex items-center gap-2 ${
              isLight ? 'text-slate-800' : 'text-slate-100'
            }`}>
              <FolderOpen className={`w-4 h-4 ${isLight ? 'text-blue-600' : 'text-amber-400'}`} />
              <span>Obras Registradas ({filteredObras.length})</span>
            </h2>

            {/* Status Filter Pills */}
            <div className={`flex items-center p-0.5 rounded-lg border text-[11px] ${
              isLight ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-700'
            }`}>
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                  statusFilter === 'all'
                    ? isLight ? 'bg-blue-600 text-white' : 'bg-amber-500 text-slate-950'
                    : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-300 hover:text-white'
                }`}
              >
                Todas ({statusCounts.all})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('en_curso')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                  statusFilter === 'en_curso'
                    ? isLight ? 'bg-blue-600 text-white' : 'bg-amber-500 text-slate-950'
                    : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-300 hover:text-white'
                }`}
              >
                En Curso ({statusCounts.enCurso})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('terminada')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                  statusFilter === 'terminada'
                    ? isLight ? 'bg-blue-600 text-white' : 'bg-amber-500 text-slate-950'
                    : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-300 hover:text-white'
                }`}
              >
                Terminadas ({statusCounts.terminada})
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            {/* Quick Sort Selector */}
            <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs ${
              isLight ? 'bg-white border-slate-300 text-slate-700' : 'bg-slate-900 border-slate-700 text-slate-200'
            }`}>
              <ArrowUpDown className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-blue-600' : 'text-amber-400'}`} />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'name' | 'updatedAt' | 'holes' | 'meters')}
                className="bg-transparent font-semibold text-xs outline-none cursor-pointer pr-1"
                title="Ordenar tarjetas de obra"
              >
                <option value="name" className={isLight ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                  Orden: Nombre A–Z
                </option>
                <option value="updatedAt" className={isLight ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                  Orden: Más reciente
                </option>
                <option value="holes" className={isLight ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                  Orden: Más agujeros
                </option>
                <option value="meters" className={isLight ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'}>
                  Orden: Más metros
                </option>
              </select>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className={`w-4 h-4 absolute left-3 top-2.5 ${isLight ? 'text-slate-400' : 'text-slate-400'}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar obra o archivo CSV..."
                className={`w-full pl-9 pr-3 py-2 rounded-xl border text-xs outline-none transition-colors ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-900 placeholder-slate-400 focus:border-blue-500'
                    : 'bg-slate-900 border-slate-700 text-slate-100 placeholder-slate-400 focus:border-amber-400'
                }`}
              />
            </div>
          </div>
        </div>
      )}

      {/* Empty State or Cards Grid */}
      {obras.length === 0 ? (
        <div
          className={`rounded-2xl border p-8 sm:p-10 text-center space-y-6 ${
            isLight ? 'bg-white border-slate-200 shadow-sm' : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="max-w-lg mx-auto space-y-3">
            <div
              className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center ${
                isLight ? 'bg-blue-50 text-blue-600 border border-blue-200' : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
              }`}
            >
              <FolderPlus className="w-7 h-7" />
            </div>
            <h3 className={`text-lg font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Todavía no hay obras cargadas en este portal
            </h3>
            <p className={`text-xs sm:text-sm ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Selecciona o arrastra tu carpeta <span className="font-mono font-bold">calculadora</span> para crear automáticamente una tarjeta por cada subcarpeta de obra:
            </p>
          </div>

          <div
            className={`max-w-md mx-auto text-left p-4 rounded-xl border font-mono text-xs space-y-1 ${
              isLight ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-slate-950 border-slate-800 text-slate-300'
            }`}
          >
            <div>📁 calculadora/</div>
            <div className="pl-4">├── 🌐 CALC_perfo_offline.html</div>
            <div className="pl-4">├── 📁 MASA/ <span className="opacity-70">(despiece.csv, logo.png...)</span></div>
            <div className="pl-4">└── 📁 PAE/ <span className="opacity-70">(perforaciones.csv, logo.jpg...)</span></div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => dirInputRef.current?.click()}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer ${
                isLight ? 'bg-blue-600 hover:bg-blue-700 text-white' : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              <FolderSync className="w-4 h-4" />
              Seleccionar Carpeta "calculadora"
            </button>
            <button
              type="button"
              onClick={() => onLoadSampleAsObra('vmc')}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                isLight
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
              }`}
            >
              Probar con Ejemplo VMC
            </button>
            <button
              type="button"
              onClick={() => onLoadSampleAsObra('n29000')}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                isLight
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
              }`}
            >
              Probar con Ejemplo N29000
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredObras.map((obra) => {
            const { partsCount, holesCount, roundedMeters } = getObraMetrics(obra);
            const isSelected = activeObraId === obra.id;
            const changeBadge = recentlyChangedMap[obra.id];
            const isEditingThisName = editingObraId === obra.id;

            return (
              <div
                key={obra.id}
                className={`rounded-2xl border-2 p-5 flex flex-col justify-between transition-all ${
                  isSelected
                    ? isLight
                      ? 'bg-white border-blue-600 shadow-md ring-2 ring-blue-100'
                      : 'bg-slate-900 border-amber-400 shadow-md ring-2 ring-amber-500/20'
                    : isLight
                    ? 'bg-white border-slate-200 hover:border-blue-400 shadow-sm hover:shadow-md'
                    : 'bg-slate-900 border-slate-700/80 hover:border-amber-500/60 shadow-sm'
                }`}
              >
                <div>
                  {/* Card Top Meta Row */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {/* Clickable Status Tag: EN CURSO <-> TERMINADA */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleObraStatus(obra.id);
                        }}
                        title={
                          obra.status === 'terminada'
                            ? 'Clic para cambiar a EN CURSO'
                            : 'Clic para cambiar a TERMINADA'
                        }
                        className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border flex items-center gap-1 transition-colors cursor-pointer ${
                          obra.status === 'terminada'
                            ? isLight
                              ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border-emerald-300'
                              : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/40'
                            : isLight
                            ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300'
                            : 'bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border-sky-500/40'
                        }`}
                      >
                        {obra.status === 'terminada' ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            <span>TERMINADA</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3 h-3" />
                            <span>EN CURSO</span>
                          </>
                        )}
                      </button>

                      {changeBadge === 'created' && (
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-emerald-600 text-white flex items-center gap-1">
                          <Sparkles className="w-2.5 h-2.5" /> Nueva
                        </span>
                      )}
                      {changeBadge === 'updated' && (
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-sky-600 text-white">
                          Actualizada
                        </span>
                      )}
                    </div>

                    {/* Delete button with inline confirm */}
                    {confirmDeleteId === obra.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteObra(obra.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                            isLight ? 'bg-slate-200 text-slate-700' : 'bg-slate-800 text-slate-200'
                          }`}
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(obra.id)}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                          isLight
                            ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                            : 'text-slate-400 hover:text-rose-400 hover:bg-rose-950/60'
                        }`}
                        title="Eliminar tarjeta de obra"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Obra Logo + Title with Inline Rename & Logo Upload */}
                  <div
                    onClick={() => {
                      if (!isEditingThisName) onSelectObra(obra.id, 'csv');
                    }}
                    className={`flex items-center gap-3 mb-4 group ${isEditingThisName ? '' : 'cursor-pointer'}`}
                  >
                    {/* Logo tile + hover upload/clear controls */}
                    <div className="relative shrink-0 group/logo">
                      {obra.logoDataUrl ? (
                        <div className={`w-14 h-14 rounded-xl border p-1.5 flex items-center justify-center bg-white overflow-hidden transition-transform group-hover:scale-105 ${
                          isLight ? 'border-slate-200 shadow-xs' : 'border-slate-600 shadow-sm'
                        }`}>
                          <img
                            src={obra.logoDataUrl}
                            alt={`Logo ${obra.name}`}
                            className="w-full h-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className={`w-12 h-12 rounded-xl border flex items-center justify-center ${
                          isLight
                            ? 'bg-blue-50 border-blue-200 text-blue-600'
                            : 'bg-slate-950 border-slate-700 text-amber-400'
                        }`}>
                          <FolderOpen className="w-5 h-5" />
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPendingLogoObraId(obra.id);
                          logoInputRef.current?.click();
                        }}
                        title={obra.logoDataUrl ? 'Cambiar logo de obra' : 'Cargar logo de obra'}
                        className={`absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-lg border flex items-center justify-center shadow-sm transition-all cursor-pointer opacity-85 hover:opacity-100 ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                            : 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700 hover:text-amber-300'
                        }`}
                      >
                        <ImagePlus className="w-3 h-3" />
                      </button>

                      {obra.logoDataUrl && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateObraLogo(obra.id, undefined);
                          }}
                          title="Quitar logo de obra"
                          className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center opacity-0 group-hover/logo:opacity-100 transition-opacity cursor-pointer shadow-xs"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      {isEditingThisName ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-1"
                        >
                          <input
                            type="text"
                            value={editingObraName}
                            onChange={(e) => setEditingObraName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveRename(obra.id);
                              if (e.key === 'Escape') {
                                setEditingObraId(null);
                                setEditingObraName('');
                              }
                            }}
                            autoFocus
                            className={`min-w-0 flex-1 px-2 py-1 rounded-lg border text-sm font-black font-mono outline-none ${
                              isLight
                                ? 'bg-white border-blue-500 text-slate-950'
                                : 'bg-slate-950 border-amber-400 text-white'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveRename(obra.id)}
                            className={`p-1.5 rounded-lg cursor-pointer ${
                              isLight ? 'bg-blue-600 hover:bg-blue-700 text-white' : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                            }`}
                            title="Guardar nombre"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingObraId(null);
                              setEditingObraName('');
                            }}
                            className={`p-1.5 rounded-lg cursor-pointer ${
                              isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700' : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                            }`}
                            title="Cancelar"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <h3
                            className={`text-lg font-black font-mono tracking-tight truncate ${
                              isLight ? 'text-slate-950 group-hover:text-blue-700' : 'text-white group-hover:text-amber-300'
                            }`}
                            title={obra.name}
                          >
                            {obra.name}
                          </h3>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingObraId(obra.id);
                              setEditingObraName(obra.name);
                            }}
                            title="Editar nombre de la obra"
                            className={`p-1 rounded-md opacity-70 hover:opacity-100 transition-all cursor-pointer shrink-0 ${
                              isLight
                                ? 'text-slate-500 hover:text-blue-700 hover:bg-blue-50'
                                : 'text-slate-400 hover:text-amber-300 hover:bg-slate-800'
                            }`}
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                      <div className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                        Actualizado: {new Date(obra.updatedAt).toLocaleString('es-AR', {
                          day: '2-digit',
                          month: '2-digit',
                          year: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Metrics Grid */}
                  <div className="grid grid-cols-3 gap-2 mb-4 font-mono text-center">
                    <div className={`p-2 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-700/80'}`}>
                      <div className={`text-[10px] font-sans font-bold uppercase flex items-center justify-center gap-1 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                        <Package className="w-3 h-3" /> Piezas
                      </div>
                      <div className={`text-sm font-black mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {partsCount.toLocaleString()}
                      </div>
                    </div>

                    <div className={`p-2 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-700/80'}`}>
                      <div className={`text-[10px] font-sans font-bold uppercase flex items-center justify-center gap-1 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                        <Wrench className="w-3 h-3" /> Aguj.
                      </div>
                      <div className={`text-sm font-black mt-0.5 ${isLight ? 'text-blue-700' : 'text-amber-400'}`}>
                        {holesCount.toLocaleString()}
                      </div>
                    </div>

                    <div className={`p-2 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-700/80'}`}>
                      <div className={`text-[10px] font-sans font-bold uppercase flex items-center justify-center gap-1 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                        <Ruler className="w-3 h-3" /> Metros
                      </div>
                      <div className={`text-sm font-black mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {roundedMeters}m
                      </div>
                    </div>
                  </div>

                  {/* Loaded Files Pills */}
                  <div className="mb-4">
                    <div className={`text-[10px] font-bold uppercase mb-1.5 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                      Archivos ({obra.loadedFiles.length}):
                    </div>
                    {obra.loadedFiles.length === 0 ? (
                      <div className={`text-xs italic ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        Carpeta sin CSV cargados aún
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {obra.loadedFiles.slice(0, 3).map((fname, i) => (
                          <span
                            key={i}
                            className={`text-[10px] font-mono px-2 py-0.5 rounded border truncate max-w-[160px] ${
                              isLight
                                ? 'bg-blue-50/70 border-blue-200 text-blue-900'
                                : 'bg-slate-950 border-slate-700 text-slate-200'
                            }`}
                            title={fname}
                          >
                            {fname}
                          </span>
                        ))}
                        {obra.loadedFiles.length > 3 && (
                          <span
                            className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                              isLight ? 'bg-slate-100 text-slate-700' : 'bg-slate-800 text-slate-200'
                            }`}
                          >
                            +{obra.loadedFiles.length - 3} más
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Buttons Footer */}
                <div className={`pt-3 border-t flex items-center gap-2 ${isLight ? 'border-slate-100' : 'border-slate-800'}`}>
                  <button
                    type="button"
                    onClick={() => onSelectObra(obra.id, 'csv')}
                    className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-blue-600 hover:bg-blue-700 text-white'
                        : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    }`}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Abrir Planilla</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectObra(obra.id, 'print')}
                    className={`py-2 px-2.5 rounded-xl font-semibold text-xs border flex items-center gap-1 transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-slate-50 hover:bg-blue-50 border-slate-300 text-slate-800 hover:text-blue-700 hover:border-blue-300'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                    }`}
                    title="Ver Resumen de Perforaciones"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Resumen</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectObra(obra.id, 'analytics')}
                    className={`py-2 px-2.5 rounded-xl font-semibold text-xs border flex items-center gap-1 transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-slate-50 hover:bg-blue-50 border-slate-300 text-slate-800 hover:text-blue-700 hover:border-blue-300'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                    }`}
                    title="Ver Análisis de Datos"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
