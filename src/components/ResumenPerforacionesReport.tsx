import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Printer, 
  FileSpreadsheet, 
  Ruler, 
  EyeOff, 
  SlidersHorizontal,
  Download,
  BarChart3,
  Boxes,
  CircleDot,
  Image as ImageIcon,
  ChevronDown,
  RotateCcw
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { PartRecord, DiameterSummary, ObraReportPreferences } from '../types';
import { buildThicknessMatrix, exportPartsToReimportableCsv, exportThicknessMatrixToCsv } from '../utils/csvParser';
import defaultLogo from '@/public/assets/aistudio/ImagotipoV_06__1__39317061.png';

interface ResumenPerforacionesReportProps {
  obraId?: string;
  parts: PartRecord[];
  diameterSummary: DiameterSummary[];
  totalPartsCount: number;
  totalHolesProduction: number;
  headerMetadata: string[];
  obraTitle: string;
  obraLogoUrl?: string;
  reportPreferences?: ObraReportPreferences;
  onUpdateReportPreferences?: (obraId: string, prefs: ObraReportPreferences) => void;
  theme?: 'light' | 'dark';
}

export const ResumenPerforacionesReport: React.FC<ResumenPerforacionesReportProps> = ({
  obraId,
  parts,
  totalPartsCount,
  obraTitle = 'VMC',
  obraLogoUrl,
  reportPreferences,
  onUpdateReportPreferences,
  theme = 'light',
}) => {
  const [omitCorrederas, setOmitCorrederas] = useState<boolean>(() => Boolean(reportPreferences?.omitCorrederas));
  const [excludedThicknesses, setExcludedThicknesses] = useState<string[]>(() => reportPreferences?.excludedThicknesses || []);
  const [showThicknessMenu, setShowThicknessMenu] = useState(false);
  const [includeAnalytics, setIncludeAnalytics] = useState(false);
  const [showObraLogo, setShowObraLogo] = useState(true);
  const thicknessMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOmitCorrederas(Boolean(reportPreferences?.omitCorrederas));
    setExcludedThicknesses(reportPreferences?.excludedThicknesses || []);
  }, [obraId]);

  useEffect(() => {
    if (!showThicknessMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (thicknessMenuRef.current && !thicknessMenuRef.current.contains(e.target as Node)) {
        setShowThicknessMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showThicknessMenu]);

  const logoSrc = typeof window !== 'undefined' ? (localStorage.getItem('cinter_custom_logo') || defaultLogo) : defaultLogo;

  const isLight = theme === 'light';

  // All thicknesses present in current obra (used for the exclusion selector)
  const availableThicknesses = useMemo(() => {
    const baseMatrix = buildThicknessMatrix(parts, omitCorrederas);
    return baseMatrix.matrixRows.map(r => ({
      key: r.thickness.toFixed(1),
      thickness: r.thickness,
      totalHoles: r.totalHolesInThickness,
      totalMeters: r.totalMetersInThickness,
      partsCount: r.participatingParts.length,
    }));
  }, [parts, omitCorrederas]);

  const handleOmitCorrederasChange = (checked: boolean) => {
    setOmitCorrederas(checked);
    if (obraId && onUpdateReportPreferences) {
      onUpdateReportPreferences(obraId, { omitCorrederas: checked, excludedThicknesses });
    }
  };

  const toggleExcludedThickness = (key: string) => {
    setExcludedThicknesses(prev => {
      const next = prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key];
      if (obraId && onUpdateReportPreferences) {
        onUpdateReportPreferences(obraId, { omitCorrederas, excludedThicknesses: next });
      }
      return next;
    });
  };

  const resetExcludedThicknesses = () => {
    setExcludedThicknesses([]);
    if (obraId && onUpdateReportPreferences) {
      onUpdateReportPreferences(obraId, { omitCorrederas, excludedThicknesses: [] });
    }
  };

  // Parts filtered by excluded thicknesses
  const visibleParts = useMemo(() => {
    if (excludedThicknesses.length === 0) return parts;
    const excludedSet = new Set(excludedThicknesses);
    return parts
      .map(part => {
        const remainingHoles = part.holes.filter(hole => {
          const thKey = (hole.thickness || part.thickness || 6.4).toFixed(1);
          return !excludedSet.has(thKey);
        });
        if (remainingHoles.length === part.holes.length) return part;
        const totalHolesPerPiece = remainingHoles.reduce((s, h) => s + h.countPerPiece, 0);
        return {
          ...part,
          holes: remainingHoles,
          totalHolesPerPiece,
          totalHolesAllPieces: totalHolesPerPiece * part.quantity,
        };
      })
      .filter(part => part.holes.length > 0);
  }, [parts, excludedThicknesses]);

  const displayedPartsCount = useMemo(() => {
    if (excludedThicknesses.length === 0) return totalPartsCount;
    return visibleParts.reduce((sum, p) => sum + p.quantity, 0);
  }, [excludedThicknesses.length, totalPartsCount, visibleParts]);

  // Build Thickness Matrix dynamically based on omitCorrederas and excludedThicknesses
  const matrixData = useMemo(() => {
    return buildThicknessMatrix(visibleParts, omitCorrederas);
  }, [visibleParts, omitCorrederas]);

  // Calculate total meters and holes by diameter
  const diameterTotals = useMemo(() => {
    const totals: {
      [diameter: number]: {
        holes: number;
        meters: number;
      };
    } = {};

    matrixData.uniqueDiameters.forEach(d => {
      totals[d] = { holes: 0, meters: 0 };
    });

    matrixData.matrixRows.forEach(row => {
      matrixData.uniqueDiameters.forEach(d => {
        const count = row.holesByDiameter[d] || 0;
        totals[d].holes += count;
        totals[d].meters += (count * row.thickness) / 1000;
      });
    });

    return totals;
  }, [matrixData]);

  // Count correderas in dataset (respecting excludedThicknesses)
  const correderasSummary = useMemo(() => {
    const list: {
      partId: string;
      profile: string;
      thickness: number;
      diameter: number;
      slot: string;
      countPerPiece: number;
      totalCount: number;
      meters: number;
    }[] = [];

    visibleParts.forEach(part => {
      part.holes.forEach(hole => {
        if (hole.type === 'corredera' || hole.slot) {
          const totalCount = hole.countPerPiece * part.quantity;
          const hostThickness = hole.thickness || part.thickness;
          const meters = (totalCount * hostThickness) / 1000;
          list.push({
            partId: part.partId,
            profile: part.profile,
            thickness: hostThickness,
            diameter: hole.diameter,
            slot: hole.slot || `${hole.diameter}x${hole.diameter * 2}`,
            countPerPiece: hole.countPerPiece,
            totalCount,
            meters: Math.round(meters * 100) / 100,
          });
        }
      });
    });

    const totalCorrederasCount = list.reduce((sum, c) => sum + c.totalCount, 0);
    const totalCorrederasMeters = list.reduce((sum, c) => sum + c.meters, 0);

    return { list, totalCorrederasCount, totalCorrederasMeters };
  }, [visibleParts]);

  // Analytics summary (Pareto by diameter, profile families, thickness load) respecting omitCorrederas & excludedThicknesses
  const analyticsData = useMemo(() => {
    const diameterMap = new Map<number, { holes: number; meters: number }>();
    const profileMap = new Map<string, {
      profileGroup: string;
      distinctPartsCount: number;
      totalPartsQty: number;
      totalHoles: number;
      totalMeters: number;
    }>();
    const thicknessMap = new Map<number, {
      thickness: number;
      partsCount: number;
      totalHoles: number;
      totalMeters: number;
      partsList: Set<string>;
    }>();

    let totalFilteredHoles = 0;

    visibleParts.forEach(part => {
      const rawProfile = part.profile.trim().toUpperCase();
      let group = 'PLACA / OTRO';
      if (rawProfile.startsWith('W ')) group = 'PERFIL W';
      else if (rawProfile.startsWith('HP')) group = 'PERFIL HP';
      else if (rawProfile.startsWith('HI')) group = 'PERFIL HI';
      else if (rawProfile.startsWith('HF')) group = 'PERFIL HF';
      else if (rawProfile.startsWith('Z') || rawProfile.startsWith('ZZ')) group = 'PERFIL Z / ZZ';
      else if (rawProfile.startsWith('PL') || rawProfile.includes('*') || rawProfile.includes('X')) {
        group = rawProfile.startsWith('PL') ? 'CHAPA PL' : 'PERFIL / CHAPA';
      }

      if (!profileMap.has(group)) {
        profileMap.set(group, {
          profileGroup: group,
          distinctPartsCount: 0,
          totalPartsQty: 0,
          totalHoles: 0,
          totalMeters: 0,
        });
      }
      const pEntry = profileMap.get(group)!;
      pEntry.distinctPartsCount += 1;
      pEntry.totalPartsQty += part.quantity;

      const partTh = part.thickness;
      if (!thicknessMap.has(partTh)) {
        thicknessMap.set(partTh, {
          thickness: partTh,
          partsCount: 0,
          totalHoles: 0,
          totalMeters: 0,
          partsList: new Set(),
        });
      }
      const tEntry = thicknessMap.get(partTh)!;
      tEntry.partsCount += part.quantity;
      tEntry.partsList.add(part.partId);

      part.holes.forEach(hole => {
        if (omitCorrederas && (hole.type === 'corredera' || hole.slot)) return;
        const count = hole.countPerPiece * part.quantity;
        const th = hole.thickness || part.thickness;
        const meters = (count * th) / 1000;

        totalFilteredHoles += count;

        const dCurrent = diameterMap.get(hole.diameter) || { holes: 0, meters: 0 };
        dCurrent.holes += count;
        dCurrent.meters += meters;
        diameterMap.set(hole.diameter, dCurrent);

        pEntry.totalHoles += count;
        pEntry.totalMeters += meters;

        if (!thicknessMap.has(th)) {
          thicknessMap.set(th, {
            thickness: th,
            partsCount: 0,
            totalHoles: 0,
            totalMeters: 0,
            partsList: new Set([part.partId]),
          });
        }
        const holeTEntry = thicknessMap.get(th)!;
        holeTEntry.totalHoles += count;
        holeTEntry.totalMeters += meters;
        holeTEntry.partsList.add(part.partId);
      });
    });

    const divisor = totalFilteredHoles || 1;
    const paretoData = Array.from(diameterMap.entries())
      .map(([diameter, data]) => ({
        diameter,
        suggestedTool: diameter <= 26 ? `Broca / Punzón Ø${diameter}mm` : `Fresa / Mecha especial Ø${diameter}mm`,
        totalHolesProduction: data.holes,
        percentage: Math.round((data.holes / divisor) * 1000) / 10,
        totalMeters: Math.round(data.meters * 100) / 100,
      }))
      .sort((a, b) => b.totalHolesProduction - a.totalHolesProduction);

    const profileRanking = Array.from(profileMap.values())
      .map(p => ({ ...p, totalMeters: Math.round(p.totalMeters * 100) / 100 }))
      .sort((a, b) => b.totalPartsQty - a.totalPartsQty);

    const thicknessDistribution = Array.from(thicknessMap.values())
      .map(t => ({
        thickness: t.thickness,
        partsCount: t.partsCount,
        totalHoles: t.totalHoles,
        distinctParts: t.partsList.size,
        totalMeters: Math.round(t.totalMeters * 100) / 100,
      }))
      .filter(t => t.totalHoles > 0 || t.totalMeters > 0)
      .sort((a, b) => (b.totalMeters - a.totalMeters) || (b.totalHoles - a.totalHoles) || (a.thickness - b.thickness));

    const maxThicknessMeters = Math.max(...thicknessDistribution.map(t => t.totalMeters), 1);
    const totalThicknessMeters = thicknessDistribution.reduce((sum, t) => sum + t.totalMeters, 0) || 1;

    return { paretoData, profileRanking, thicknessDistribution, maxThicknessMeters, totalThicknessMeters };
  }, [visibleParts, omitCorrederas]);

  const handlePrint = () => {
    window.print();
  };

  // Export Matrix to Excel
  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    // 1. Matrix Sheet
    const matrixRowsExport: any[] = [];
    matrixData.matrixRows.forEach(row => {
      const rowObj: any = {
        'Espesor de Chapa / Perfil (mm)': `${row.thickness.toFixed(1)} mm`,
      };

      matrixData.uniqueDiameters.forEach(d => {
        rowObj[`Ø ${d.toFixed(1)} mm`] = row.holesByDiameter[d] || 0;
      });

      rowObj['Total Agujeros Espesor'] = row.totalHolesInThickness;
      rowObj['Metros a Mecanizar (m)'] = row.totalMetersInThickness.toFixed(2);
      rowObj['Marcas / Piezas de este espesor'] = row.participatingParts.slice(0, 10).join(', ') + (row.participatingParts.length > 10 ? '...' : '');

      matrixRowsExport.push(rowObj);
    });

    // Totals Rows
    const totalHolesRow: any = {
      'Espesor de Chapa / Perfil (mm)': 'TOTAL AGUJEROS POR DIÁMETRO',
    };
    matrixData.uniqueDiameters.forEach(d => {
      totalHolesRow[`Ø ${d.toFixed(1)} mm`] = diameterTotals[d]?.holes || 0;
    });
    totalHolesRow['Total Agujeros Espesor'] = matrixData.grandTotalHoles;
    totalHolesRow['Metros a Mecanizar (m)'] = matrixData.grandTotalMeters.toFixed(2);
    matrixRowsExport.push(totalHolesRow);

    const totalMetersRow: any = {
      'Espesor de Chapa / Perfil (mm)': 'METROS A MECANIZAR POR DIÁMETRO (m)',
    };
    matrixData.uniqueDiameters.forEach(d => {
      totalMetersRow[`Ø ${d.toFixed(1)} mm`] = (diameterTotals[d]?.meters || 0).toFixed(2);
    });
    totalMetersRow['Total Agujeros Espesor'] = '-';
    totalMetersRow['Metros a Mecanizar (m)'] = matrixData.grandTotalMeters.toFixed(2);
    matrixRowsExport.push(totalMetersRow);

    const ws1 = XLSX.utils.json_to_sheet(matrixRowsExport);
    XLSX.utils.book_append_sheet(wb, ws1, `Resumen Espesores - ${obraTitle}`);

    // 2. Correderas Sheet
    if (!omitCorrederas && correderasSummary.list.length > 0) {
      const correderasRows = correderasSummary.list.map(c => ({
        'Marca / Pieza': c.partId,
        'Perfil': c.profile,
        'Espesor (mm)': c.thickness,
        'Diámetro Base': `Ø ${c.diameter.toFixed(1)}`,
        'Medidas Corredera': c.slot,
        'Correderas por Pieza': c.countPerPiece,
        'Total Correderas Lote': c.totalCount,
        'Metros Perforados (m)': c.meters.toFixed(2),
      }));
      const ws2 = XLSX.utils.json_to_sheet(correderasRows);
      XLSX.utils.book_append_sheet(wb, ws2, 'Detalle Correderas');
    }

    XLSX.writeFile(wb, `Resumen_Perforaciones_${obraTitle}_${Date.now()}.xlsx`);
  };

  // Export full parts and holes in re-importable metallurgy CSV format (to continue adding data later)
  const handleExportReimportableCsv = () => {
    if (parts.length === 0) return;
    const csvContent = exportPartsToReimportableCsv(parts, obraTitle);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `Planilla_${obraTitle.replace(/\s+/g, '_')}_${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  // Export thickness matrix as CSV
  const handleExportMatrixCsv = () => {
    const csvContent = exportThicknessMatrixToCsv(
      matrixData.matrixRows,
      matrixData.uniqueDiameters,
      diameterTotals,
      matrixData.grandTotalHoles,
      matrixData.grandTotalMeters,
      obraTitle
    );
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `Matriz_Espesores_${obraTitle.replace(/\s+/g, '_')}_${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const currentDate = new Date().toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return (
    <div className="space-y-4">
      {/* Compact Print & Export Action Bar (hidden when printing) */}
      <div className={`print:hidden rounded-xl px-4 py-3 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 border transition-colors ${
        isLight 
          ? 'bg-white border-slate-200 shadow-sm' 
          : 'bg-slate-900 border-slate-700/80 shadow-sm'
      }`}>
        <div className="flex flex-wrap items-center gap-2">
          {/* Checkbox Omitir Correderas */}
          <label className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
            omitCorrederas
              ? isLight
                ? 'bg-purple-50 border-purple-300 text-purple-900'
                : 'bg-purple-500/20 border-purple-500/50 text-purple-200'
              : isLight 
              ? 'bg-slate-50 border-slate-300 hover:border-blue-400 text-slate-700' 
              : 'bg-slate-950 border-slate-700 hover:border-amber-500/50 text-slate-200'
          }`}>
            <input
              type="checkbox"
              checked={omitCorrederas}
              onChange={e => handleOmitCorrederasChange(e.target.checked)}
              className={isLight ? 'accent-purple-600 w-3.5 h-3.5 rounded cursor-pointer' : 'accent-purple-400 w-3.5 h-3.5 rounded cursor-pointer'}
            />
            <span className="flex items-center gap-1.5">
              <EyeOff className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              Omitir correderas
              {correderasSummary.totalCorrederasCount > 0 && (
                <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                  isLight ? 'bg-purple-100 text-purple-800' : 'bg-slate-800 text-purple-300'
                }`}>
                  {correderasSummary.totalCorrederasCount} u.
                </span>
              )}
            </span>
          </label>

          {/* Dropdown Omitir Espesores */}
          {availableThicknesses.length > 0 && (
            <div className="relative" ref={thicknessMenuRef}>
              <button
                type="button"
                onClick={() => setShowThicknessMenu(prev => !prev)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                  excludedThicknesses.length > 0
                    ? isLight
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                    : isLight
                    ? 'bg-slate-50 border-slate-300 hover:border-blue-400 text-slate-700'
                    : 'bg-slate-950 border-slate-800 hover:border-amber-500/40 text-slate-200'
                }`}
              >
                <EyeOff className={`w-3.5 h-3.5 ${
                  excludedThicknesses.length > 0
                    ? isLight ? 'text-amber-600' : 'text-amber-400'
                    : isLight ? 'text-slate-500' : 'text-slate-400'
                }`} />
                <span>Omitir espesores</span>
                {excludedThicknesses.length > 0 && (
                  <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${
                    isLight ? 'bg-amber-200 text-amber-900' : 'bg-amber-950 text-amber-300'
                  }`}>
                    {excludedThicknesses.length} oculto{excludedThicknesses.length === 1 ? '' : 's'}
                  </span>
                )}
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showThicknessMenu ? 'rotate-180' : ''}`} />
              </button>

              {showThicknessMenu && (
                <div className={`absolute z-30 left-0 mt-1.5 w-72 rounded-xl border shadow-xl p-2.5 space-y-2 backdrop-blur-md ${
                  isLight
                    ? 'bg-white/98 border-slate-300 text-slate-800 shadow-slate-300/50'
                    : 'bg-slate-900/98 border-slate-700 text-slate-100 shadow-black/80'
                }`}>
                  <div className={`flex items-center justify-between gap-2 pb-2 border-b text-[11px] ${
                    isLight ? 'border-slate-200' : 'border-slate-800'
                  }`}>
                    <span className={isLight ? 'text-slate-600 font-semibold' : 'text-slate-400 font-semibold'}>
                      Tildá los espesores a ocultar:
                    </span>
                    {excludedThicknesses.length > 0 && (
                      <button
                        type="button"
                        onClick={resetExcludedThicknesses}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded font-semibold cursor-pointer ${
                          isLight
                            ? 'hover:bg-blue-50 text-blue-700'
                            : 'hover:bg-slate-800 text-amber-300'
                        }`}
                      >
                        <RotateCcw className="w-3 h-3" />
                        Ver todos
                      </button>
                    )}
                  </div>

                  <div className="max-h-60 overflow-y-auto space-y-0.5 pr-1">
                    {availableThicknesses.map(item => {
                      const isExcluded = excludedThicknesses.includes(item.key);
                      return (
                        <label
                          key={item.key}
                          className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-xs cursor-pointer transition-colors select-none ${
                            isExcluded
                              ? isLight
                                ? 'bg-amber-50 hover:bg-amber-100/80 text-amber-950'
                                : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-200'
                              : isLight
                              ? 'hover:bg-slate-100 text-slate-700'
                              : 'hover:bg-slate-800/70 text-slate-200'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={isExcluded}
                              onChange={() => toggleExcludedThickness(item.key)}
                              className={`w-3.5 h-3.5 rounded cursor-pointer ${
                                isLight ? 'accent-amber-600' : 'accent-amber-400'
                              }`}
                            />
                            <span className={`font-mono font-bold ${isExcluded ? 'line-through opacity-75' : ''}`}>
                              {item.key} mm
                            </span>
                            {isExcluded && (
                              <span className={`text-[10px] font-sans font-semibold px-1.5 py-0.2 rounded ${
                                isLight ? 'bg-amber-200/80 text-amber-900' : 'bg-amber-950 text-amber-300'
                              }`}>
                                Oculto
                              </span>
                            )}
                          </div>
                          <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded ${
                            isLight ? 'bg-slate-200/80 text-slate-700' : 'bg-slate-800 text-slate-300'
                          }`}>
                            {item.totalHoles.toLocaleString()} ag.
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Checkbox Incluir Análisis de Datos en PDF */}
          <label className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
            includeAnalytics
              ? isLight
                ? 'bg-blue-50 border-blue-400 text-blue-900'
                : 'bg-amber-500/15 border-amber-500/50 text-amber-200'
              : isLight 
              ? 'bg-slate-50 border-slate-300 hover:border-blue-400 text-slate-700' 
              : 'bg-slate-950 border-slate-800 hover:border-amber-500/40 text-slate-200'
          }`}>
            <input
              type="checkbox"
              checked={includeAnalytics}
              onChange={e => setIncludeAnalytics(e.target.checked)}
              className={isLight ? 'accent-blue-600 w-3.5 h-3.5 rounded cursor-pointer' : 'accent-amber-400 w-3.5 h-3.5 rounded cursor-pointer'}
            />
            <span className="flex items-center gap-1.5">
              <BarChart3 className={`w-3.5 h-3.5 ${isLight ? 'text-blue-600' : 'text-amber-400'}`} />
              Incluir Análisis de Datos en PDF
            </span>
          </label>

          {/* Checkbox Incluir Logo de Obra (when folder has a logo image) */}
          {obraLogoUrl && (
            <label className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
              showObraLogo
                ? isLight
                  ? 'bg-blue-50 border-blue-400 text-blue-900'
                  : 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                : isLight 
                ? 'bg-slate-50 border-slate-300 hover:border-blue-400 text-slate-700' 
                : 'bg-slate-950 border-slate-800 hover:border-amber-500/40 text-slate-200'
            }`}>
              <input
                type="checkbox"
                checked={showObraLogo}
                onChange={e => setShowObraLogo(e.target.checked)}
                className={isLight ? 'accent-blue-600 w-3.5 h-3.5 rounded cursor-pointer' : 'accent-amber-400 w-3.5 h-3.5 rounded cursor-pointer'}
              />
              <span className="flex items-center gap-1.5">
                <ImageIcon className={`w-3.5 h-3.5 ${isLight ? 'text-blue-600' : 'text-amber-400'}`} />
                Logo de obra en PDF
              </span>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportReimportableCsv}
            disabled={parts.length === 0}
            className={`px-3 py-1.5 font-semibold text-xs rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed border ${
              isLight 
                ? 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-300' 
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
            title="Descarga la planilla en formato CSV compatible para poder abrirlo o seguir agregándole datos después"
          >
            <Download className="w-3.5 h-3.5" />
            Planilla CSV
          </button>

          <button
            onClick={handleExportMatrixCsv}
            disabled={parts.length === 0}
            className={`px-3 py-1.5 font-semibold text-xs rounded-lg transition-colors flex items-center gap-1 border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              isLight 
                ? 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-300' 
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
            title="Descargar la matriz de espesores y diámetros como CSV"
          >
            <Download className="w-3.5 h-3.5" />
            CSV Matriz
          </button>

          <button
            onClick={handleExportExcel}
            disabled={parts.length === 0}
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>

          <button
            onClick={handlePrint}
            className={`px-3.5 py-1.5 font-bold text-xs rounded-lg transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer ${
              isLight 
                ? 'bg-blue-600 hover:bg-blue-700 text-white' 
                : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
            }`}
          >
            <Printer className="w-3.5 h-3.5" />
            Imprimir / Guardar PDF
          </button>
        </div>
      </div>

      {/* PRINTABLE REPORT SHEET: SIMPLIFIED, CRISP, LIGHT-THEME FOR SHOP FLOOR & PDF */}
      <div className="bg-white text-slate-900 p-6 sm:p-8 rounded-xl shadow-lg max-w-6xl mx-auto border border-slate-200 print:border-none print:shadow-none print:p-0 print:m-0 print:max-w-full font-sans">
        
        {/* Header Block with CINTER Official Logo, Obra Title, Metadata, and optional Obra Client Logo */}
        <div className="border-b-2 border-blue-900 pb-4 mb-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-4">
            {/* CINTER Logo */}
            <div className="h-14 w-auto flex items-center justify-center bg-white shrink-0">
              <img 
                src={logoSrc} 
                alt="CINTER Logo" 
                className="h-12 w-auto object-contain"
              />
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-black uppercase tracking-tight text-blue-950 flex items-center gap-2">
                <span>RESUMEN DE PERFORACIONES</span>
              </div>
              <div className="text-sm font-black text-blue-700 tracking-wide font-mono">
                OBRA / PROYECTO: {obraTitle}
              </div>
              <div className="text-[11px] font-medium text-slate-600 uppercase tracking-wider">
                Análisis de Perforaciones de Taladrado y Punzonado CNC por Espesor y Diámetro
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-center">
            {/* Metadata Badge Box */}
            <div className="text-right text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-0.5 print:bg-transparent print:border-none print:p-0">
              <div><strong>Fecha:</strong> {currentDate}</div>
              <div><strong>Piezas:</strong> {displayedPartsCount.toLocaleString()} u. · <strong>Total:</strong> {matrixData.grandTotalHoles.toLocaleString()} ag. · <strong>{matrixData.grandTotalMeters.toFixed(2)} m</strong></div>
              <div>
                <strong>Condición:</strong> {omitCorrederas ? 'Correderas Omitidas' : 'Pasantes + Correderas'}
                {excludedThicknesses.length > 0 && (
                  <span className="text-amber-800 font-semibold">
                    {' '}· Sin espesores: {excludedThicknesses.slice().sort((a, b) => parseFloat(a) - parseFloat(b)).map(t => `${t}mm`).join(', ')}
                  </span>
                )}
              </div>
            </div>

            {/* Optional Obra Client Logo */}
            {obraLogoUrl && showObraLogo && (
              <div className="h-14 w-14 rounded-lg border border-slate-200 bg-white p-1 flex items-center justify-center shrink-0">
                <img
                  src={obraLogoUrl}
                  alt={`Logo ${obraTitle}`}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            )}
          </div>
        </div>

        {/* 1. MAIN MATRIX TABLE: THICKNESS (ROWS) vs DIAMETER (COLUMNS) */}
        <div className="mb-6 space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-wider text-blue-950 flex items-center gap-1.5">
              <Ruler className="w-4 h-4 text-blue-700" />
              1. Matriz de Perforaciones: Espesores de Acero vs Diámetros de Herramienta
            </h4>
            <span className="text-[11px] text-slate-500 font-medium">
              Valores en celdas: <strong>Cantidad de agujeros</strong>
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-300 rounded-md">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-blue-900 text-white font-bold uppercase text-[10px]">
                  <th className="p-2 border-r border-blue-800 w-32">
                    Espesor (mm)
                  </th>
                  {matrixData.uniqueDiameters.map(d => (
                    <th key={d} className="p-2 text-center border-r border-blue-800">
                      Ø {d.toFixed(1)}
                    </th>
                  ))}
                  <th className="p-2 text-right border-r border-blue-800 bg-blue-950/80 w-28">
                    Total Agujeros
                  </th>
                  <th className="p-2 text-right bg-blue-800 text-white font-black w-36">
                    Metros (% Carga)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono text-xs">
                {matrixData.matrixRows.length === 0 ? (
                  <tr>
                    <td colSpan={matrixData.uniqueDiameters.length + 3} className="p-6 text-center font-sans text-slate-500 italic">
                      {excludedThicknesses.length > 0
                        ? 'Todos los espesores fueron ocultados. Usá "Omitir espesores → Ver todos" para volver a mostrarlos.'
                        : 'No hay perforaciones para mostrar con la configuración actual.'}
                    </td>
                  </tr>
                ) : (
                  matrixData.matrixRows.map((row, idx) => {
                    const loadPct = matrixData.grandTotalMeters > 0
                      ? (row.totalMetersInThickness / matrixData.grandTotalMeters) * 100
                      : 0;
                    return (
                    <tr key={row.thickness} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/80'}>
                      {/* Espesor Label */}
                      <td className="p-2 font-bold text-slate-900 border-r border-slate-300 bg-slate-100/70 font-sans">
                        <span className="font-mono text-xs font-black text-blue-900">{row.thickness.toFixed(1)}</span> mm
                        <span className="text-[10px] text-slate-500 block font-normal font-sans">
                          ({row.participatingParts.length} marcas)
                        </span>
                      </td>

                      {/* Holes count per diameter */}
                      {matrixData.uniqueDiameters.map(d => {
                        const count = row.holesByDiameter[d] || 0;
                        return (
                          <td
                            key={d}
                            className={`p-2 text-center border-r border-slate-200 ${
                              count > 0 ? 'font-bold text-slate-950' : 'text-slate-300'
                            }`}
                          >
                            {count > 0 ? count.toLocaleString() : '-'}
                          </td>
                        );
                      })}

                      {/* Row Total Holes */}
                      <td className="p-2 text-right font-bold text-slate-900 border-r border-slate-300 bg-slate-100/60">
                        {row.totalHolesInThickness.toLocaleString()}
                      </td>

                      {/* Row Total Meters + Load % */}
                      <td className="p-2 text-right font-black text-blue-800 bg-blue-50/60">
                        <div>{row.totalMetersInThickness.toFixed(2)} m</div>
                        <div className="text-[10px] font-semibold text-blue-700/90">
                          {loadPct.toFixed(1)}%
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>

              {/* FOOTER TOTALS */}
              <tfoot>
                {/* 1. Total Holes by Diameter */}
                <tr className="bg-slate-200 font-mono font-bold text-slate-950 border-t-2 border-slate-400">
                  <td className="p-2 uppercase font-sans text-[10px] font-black border-r border-slate-300">
                    Total Agujeros:
                  </td>
                  {matrixData.uniqueDiameters.map(d => (
                    <td key={d} className="p-2 text-center border-r border-slate-300 text-slate-950 font-black">
                      {(diameterTotals[d]?.holes || 0).toLocaleString()}
                    </td>
                  ))}
                  <td className="p-2 text-right font-black border-r border-slate-300 bg-slate-300">
                    {matrixData.grandTotalHoles.toLocaleString()}
                  </td>
                  <td className="p-2 text-right font-black text-blue-900 bg-blue-100">
                    {matrixData.grandTotalMeters.toFixed(2)} m
                  </td>
                </tr>

                {/* 2. Total Meters to Machine by Diameter */}
                <tr className="bg-blue-100/90 font-mono font-black text-blue-950 border-t border-blue-200 text-xs">
                  <td className="p-2 uppercase font-sans text-[10px] font-black border-r border-blue-200 text-blue-900">
                    Metros a Mecanizar (m):
                  </td>
                  {matrixData.uniqueDiameters.map(d => (
                    <td key={d} className="p-2 text-center border-r border-blue-200 text-blue-900 font-bold">
                      {(diameterTotals[d]?.meters || 0).toFixed(2)} m
                    </td>
                  ))}
                  <td className="p-2 text-right border-r border-blue-200 font-sans text-[10px] text-blue-800">
                    GRAN TOTAL:
                  </td>
                  <td className="p-2 text-right font-black text-blue-950 text-xs bg-blue-200">
                    {matrixData.grandTotalMeters.toFixed(2)} m
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* 2. DETAIL OF CORREDERAS (SLOTTED HOLES) */}
        {!omitCorrederas && correderasSummary.list.length > 0 && (
          <div className="mb-4 space-y-2">
            <div className="flex items-center justify-between border-b border-slate-300 pb-1">
              <h4 className="text-xs font-black uppercase tracking-wider text-blue-950 flex items-center gap-1.5">
                <SlidersHorizontal className="w-4 h-4 text-purple-700" />
                2. Detalle de Correderas (Agujeros Ranurados)
              </h4>
              <span className="text-[11px] font-bold text-purple-800">
                Total: {correderasSummary.totalCorrederasCount.toLocaleString()} correderas | {correderasSummary.totalCorrederasMeters.toFixed(2)} metros a mecanizar
              </span>
            </div>

            <div className="overflow-x-auto border border-slate-300 rounded-md">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-purple-900 text-white font-bold uppercase text-[10px]">
                    <th className="p-2 border-r border-purple-800">Marca / Pieza</th>
                    <th className="p-2 border-r border-purple-800">Perfil</th>
                    <th className="p-2 text-center border-r border-purple-800">Espesor</th>
                    <th className="p-2 text-center border-r border-purple-800">Diámetro Base</th>
                    <th className="p-2 text-center border-r border-purple-800">Dimensiones Corredera</th>
                    <th className="p-2 text-center border-r border-purple-800">Cant. x Pza</th>
                    <th className="p-2 text-right border-r border-purple-800">Total Correderas Lote</th>
                    <th className="p-2 text-right">Metros Lineales (m)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono text-xs">
                  {correderasSummary.list.map((c, idx) => (
                    <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-purple-50/40'}>
                      <td className="p-2 font-bold text-slate-900 border-r border-slate-200">
                        {c.partId}
                      </td>
                      <td className="p-2 text-slate-800 border-r border-slate-200 font-sans">
                        {c.profile}
                      </td>
                      <td className="p-2 text-center border-r border-slate-200">
                        {c.thickness.toFixed(1)} mm
                      </td>
                      <td className="p-2 text-center border-r border-slate-200 font-bold text-slate-900">
                        Ø {c.diameter.toFixed(1)}
                      </td>
                      <td className="p-2 text-center border-r border-slate-200 font-bold text-purple-900 font-mono">
                        {c.slot}
                      </td>
                      <td className="p-2 text-center border-r border-slate-200">
                        {c.countPerPiece}
                      </td>
                      <td className="p-2 text-right font-black text-slate-900 border-r border-slate-200">
                        {c.totalCount.toLocaleString()}
                      </td>
                      <td className="p-2 text-right font-bold text-purple-900">
                        {c.meters.toFixed(2)} m
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3. OPTIONAL PRINTABLE DATA ANALYTICS SECTION */}
        {includeAnalytics && parts.length > 0 && (
          <div className="mt-6 pt-5 border-t-2 border-blue-900 space-y-5 [print-color-adjust:exact]">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black uppercase tracking-wider text-blue-950 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-blue-700" />
                {!omitCorrederas && correderasSummary.list.length > 0 ? '3.' : '2.'} Análisis de Datos de Producción (Diámetros, Familias de Perfiles y Espesores)
              </h4>
              <span className="text-[10px] font-semibold text-slate-600">
                {omitCorrederas ? 'Calculado sin correderas' : 'Incluye todas las perforaciones'}
              </span>
            </div>

            {/* A. Diámetros Prioritarios */}
            <div className="space-y-2 break-inside-avoid">
              <div className="text-[11px] font-black uppercase text-slate-800 flex items-center gap-1.5">
                <CircleDot className="w-3.5 h-3.5 text-blue-700" />
                Diámetros de Perforación Frecuentes (Herramientas CNC)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 gap-2.5">
                {analyticsData.paretoData.map((item, idx) => (
                  <div key={item.diameter} className="p-2.5 rounded-lg border border-slate-300 bg-slate-50 relative overflow-hidden">
                    <div className="flex items-center justify-between text-[10px] mb-1">
                      <span className={`font-black uppercase px-1.5 py-0.2 rounded ${
                        idx === 0 ? 'bg-blue-700 text-white' : 'bg-slate-200 text-slate-800'
                      }`}>
                        #{idx + 1}
                      </span>
                      <span className="font-mono font-bold text-blue-800">{item.percentage}%</span>
                    </div>
                    <div className="text-lg font-black font-mono text-slate-950 leading-tight">
                      Ø {item.diameter} <span className="text-[10px] font-sans font-semibold text-slate-600">mm</span>
                    </div>
                    <div className="text-[10px] text-slate-700 truncate mb-1.5" title={item.suggestedTool}>
                      {item.suggestedTool}
                    </div>
                    <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between text-[10px] font-mono text-slate-800">
                      <span><strong>{item.totalHolesProduction.toLocaleString()}</strong> u.</span>
                      <span><strong>{item.totalMeters}</strong> m</span>
                    </div>
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-blue-100">
                      <div className="h-full bg-blue-700" style={{ width: `${Math.max(item.percentage, 5)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* B. Consumo por Familia de Perfiles */}
            <div className="space-y-2 break-inside-avoid">
              <div className="text-[11px] font-black uppercase text-slate-800 flex items-center gap-1.5">
                <Boxes className="w-3.5 h-3.5 text-blue-700" />
                Consumo por Familia de Perfiles / Chapas
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 print:grid-cols-3 gap-2.5">
                {analyticsData.profileRanking.map(group => (
                  <div key={group.profileGroup} className="p-2.5 rounded-lg border border-slate-300 bg-slate-50">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-black font-mono text-blue-950">{group.profileGroup}</span>
                      <span className="text-[10px] font-mono text-slate-600">{group.distinctPartsCount} marcas</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 pt-1.5 border-t border-slate-200 text-center font-mono text-[10px]">
                      <div className="bg-white rounded p-1 border border-slate-200">
                        <div className="text-[9px] text-slate-600 uppercase font-sans font-bold">Piezas</div>
                        <div className="font-black text-slate-900">{group.totalPartsQty} u.</div>
                      </div>
                      <div className="bg-white rounded p-1 border border-slate-200">
                        <div className="text-[9px] text-slate-600 uppercase font-sans font-bold">Aguj.</div>
                        <div className="font-black text-blue-800">{group.totalHoles.toLocaleString()}</div>
                      </div>
                      <div className="bg-white rounded p-1 border border-slate-200">
                        <div className="text-[9px] text-slate-600 uppercase font-sans font-bold">Metros</div>
                        <div className="font-black text-slate-900">{group.totalMeters.toFixed(1)} m</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* C. Distribución de Carga por Espesores */}
            <div className="space-y-2 break-inside-avoid">
              <div className="text-[11px] font-black uppercase text-slate-800 flex items-center gap-1.5">
                <Ruler className="w-3.5 h-3.5 text-blue-700" />
                Distribución de Carga por Espesores (mm)
              </div>
              <div className="space-y-2">
                {analyticsData.thicknessDistribution.map((item, idx) => {
                  const widthPct = Math.round((item.totalMeters / analyticsData.maxThicknessMeters) * 100);
                  const sharePct = ((item.totalMeters / analyticsData.totalThicknessMeters) * 100).toFixed(1);
                  return (
                    <div key={item.thickness} className="p-2.5 rounded-lg border border-slate-300 bg-slate-50">
                      <div className="flex items-center justify-between gap-2 mb-1.5 text-[11px]">
                        <div className="flex items-center gap-2">
                          <span className={`px-1.5 py-0.5 rounded font-black font-mono text-[10px] ${
                            idx === 0 ? 'bg-blue-100 text-blue-900' : 'bg-slate-200 text-slate-700'
                          }`}>
                            #{idx + 1}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-blue-700 text-white font-black font-mono text-xs">
                            {item.thickness} mm
                          </span>
                          <span className="font-semibold text-slate-800">
                            {item.distinctParts} marcas · {item.partsCount} piezas
                          </span>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-slate-900">
                          <span>Agujeros: <strong className="text-blue-800">{item.totalHoles.toLocaleString()}</strong></span>
                          <span>
                            Metros: <strong>{item.totalMeters} m</strong>{' '}
                            <span className="text-blue-700 font-bold">({sharePct}%)</span>
                          </span>
                        </div>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden border border-slate-300">
                        <div className="h-full bg-blue-700 rounded-full" style={{ width: `${Math.max(widthPct, 4)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Note / Document Footer (No signature boxes as requested by user) */}
        <div className="mt-4 pt-3 border-t border-slate-200 text-[10px] text-slate-500 text-center flex flex-col sm:flex-row justify-between items-center gap-1">
          <span>CINTER S.R.L. · Documento de Análisis de Perforaciones emitido automáticamente · Obra: {obraTitle}</span>
          <span>Fecha de emisión: {currentDate}</span>
        </div>
      </div>
    </div>
  );
};
