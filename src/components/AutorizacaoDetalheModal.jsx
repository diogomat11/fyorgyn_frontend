import React, { useEffect, useState } from 'react';
import { X, Eye, ExternalLink, Layers, Activity, AlertTriangle, FileText, CheckCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { formatDate } from '../utils/formatters';
import Button from './ui/Button';

export const ORIGEM_META = {
    EXTERNA_PORTAL: {
        label: 'Portal',
        cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
        title: 'Guia externa — capturada no portal do convênio (cadeia TISS criada automaticamente)',
    },
    PLATAFORMA: {
        label: 'Plataforma',
        cls: 'bg-slate-500/15 text-slate-300 border-slate-500/40',
        title: 'Solicitada pela plataforma (hub)',
    },
    IMPORTACAO: {
        label: 'Importação',
        cls: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
        title: 'Solicitação criada por importação de planilha',
    },
};

export function OrigemBadge({ origem }) {
    if (!origem) return null;
    const meta = ORIGEM_META[origem];
    if (!meta) return null;
    return (
        <span
            title={meta.title}
            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${meta.cls}`}
        >
            {meta.label}
        </span>
    );
}

export function StatusGuiaBadge({ status, autorizacaoStatus, qtdeSolicitada, sessoesAutorizadas }) {
    const raw = status || '—';
    const upper = String(raw).toUpperCase();
    const qtSol = Number(qtdeSolicitada || 0);
    const qtAut = Number(sessoesAutorizadas || 0);
    const isPartial =
        upper.includes('PARCIAL') ||
        autorizacaoStatus === 'PARCIAL' ||
        (qtSol > 0 && qtAut > 0 && qtAut < qtSol);
    const isSuccess = upper.includes('AUTORIZAD') || upper.includes('LIBERAD');
    const isDenied = upper.includes('NEGAD') || upper.startsWith('ERRO') || autorizacaoStatus === 'NEGADA';
    const isAnalysis = upper.includes('ANÁLISE') || upper.includes('ANALISE') || upper.includes('PROCESSANDO');
    const isPending = upper.includes('PENDENTE') || upper.includes('AGUARDANDO');
    const isMulti = upper.includes('MÚLTIPLOS') || upper.includes('MULTIPLOS');

    const cls = isPartial
        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
        : isSuccess
            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/25'
            : isDenied
                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/25'
                : isAnalysis || isMulti
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/25'
                    : isPending
                        ? 'bg-amber-500/15 text-amber-400 border border-amber-500/25'
                        : 'bg-slate-700/70 text-slate-300 border border-slate-600/40';

    return (
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold uppercase whitespace-nowrap ${cls}`}>
            <span>{raw}</span>
            {isPartial && !upper.includes('PARCIAL') && (
                <span className="text-[9px] px-1 py-0 rounded bg-amber-500/25 text-amber-200">Parcial</span>
            )}
        </span>
    );
}

function cleanIdentifier(val) {
    if (!val) return '';
    const s = String(val).trim();
    if (!s || s === '—' || s === '-' || s.startsWith('Solicitação #')) return '';
    return s;
}

function buildFallbackItens(registro) {
    if (!registro) return [];
    if (Array.isArray(registro.itens) && registro.itens.length > 0) {
        return registro.itens.map((it) => ({
            ...it,
            status: it.status || it.status_guia || registro.status_guia,
        }));
    }
    const cod =
        registro.codigo_terapia ||
        registro.cod_procedimento_fat ||
        registro.cod_procedimento_aut ||
        '';
    const nome = registro.nome_terapia || registro.nome_procedimento || '';
    if (cod || nome || registro.qtde_solicitada != null || registro.sessoes_autorizadas != null) {
        const qtAut = Number(registro.sessoes_autorizadas ?? 0);
        const qtExec = Number(registro.sessoes_realizadas ?? 0);
        return [
            {
                id: registro.id || 'item-fallback',
                codigo_terapia: cod || '—',
                nome_terapia: nome || 'Procedimento',
                qtde_solicitada: Number(registro.qtde_solicitada ?? 0),
                sessoes_autorizadas: qtAut,
                sessoes_realizadas: qtExec,
                sessoes_a_confirmar: 0,
                saldo: Number(registro.saldo ?? (qtAut - qtExec)),
                validade: registro.validade || registro.validade_guia,
                status: registro.status_guia || registro.status || registro.status_execucao || '—',
            },
        ];
    }
    return [];
}

export default function AutorizacaoDetalheModal({ isOpen, onClose, tipo = 'autorizacao', registro }) {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [detalhe, setDetalhe] = useState(null);
    const [abaInterna, setAbaInterna] = useState('itens');

    const isSolicitacao = tipo === 'solicitacao';

    useEffect(() => {
        if (!isOpen || !registro) {
            setDetalhe(null);
            setError('');
            setAbaInterna('itens');
            return;
        }

        let cancelled = false;
        const fetchDetalhe = async () => {
            setLoading(true);
            setError('');
            try {
                const params = { tipo };
                if (registro.id_convenio) params.id_convenio = registro.id_convenio;
                const guiaVal = cleanIdentifier(registro.guia || registro.numero_guia);
                if (guiaVal) {
                    params.guia = guiaVal;
                }
                const senhaVal = cleanIdentifier(registro.senha);
                if (senhaVal) params.senha = senhaVal;
                if (registro.id || registro.base_guia_id) {
                    params.id_registro = String(registro.base_guia_id || registro.id);
                }
                const res = await api.get('/guias/detalhe', { params });
                if (!cancelled) {
                    setDetalhe(res.data);
                }
            } catch (err) {
                if (!cancelled) {
                    const statusHttp = err.response?.status;
                    const rawDetail = err.response?.data?.detail;
                    if (statusHttp === 404 && rawDetail === 'Not Found') {
                        setError('Servidor backend (:8000) ainda não recarregou a rota /api/guias/detalhe. Exibindo dados carregados na linha.');
                    } else {
                        setError(rawDetail || err.message || 'Falha ao carregar itens.');
                    }
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        fetchDetalhe();
        return () => {
            cancelled = true;
        };
    }, [isOpen, tipo, registro]);

    if (!isOpen || !registro) return null;

    const cab = detalhe?.cabecalho || {
        id_convenio: registro.id_convenio,
        nome_convenio: registro.nome_convenio,
        guia: registro.guia || registro.numero_guia,
        guia_prestador: registro.guia_prestador,
        guia_principal: registro.guia_principal,
        senha: registro.senha,
        origem: registro.origem || registro.origem_guia,
        status: registro.status_guia || registro.status,
        data_solicitacao: registro.data_solicitacao,
        data_autorizacao: registro.data_autorizacao,
        validade: registro.validade || registro.validade_guia,
        paciente: registro.nome_paciente,
        carteirinha: registro.carteirinha_numero || registro.carteirinha,
        observacao: registro.observacao,
    };

    const itens = detalhe?.itens || buildFallbackItens(registro);

    const execucoes = detalhe?.execucoes || [];
    const totalExecucoes = detalhe?.total_execucoes ?? execucoes.length;

    const totalSolicitado = itens.reduce((acc, it) => acc + Number(it.qtde_solicitada || 0), 0);
    const totalAutorizado = itens.reduce((acc, it) => acc + Number(it.sessoes_autorizadas || 0), 0);
    const totalRealizado = cab.total_executado ?? itens.reduce((acc, it) => acc + Number(it.sessoes_realizadas || 0), 0);
    const saldoTotal = cab.saldo_total ?? (totalAutorizado - totalRealizado);

    const handleOpenAutorizacaoItens = () => {
        const qs = new URLSearchParams();
        if (cab.guia) qs.set('guia', cab.guia);
        else if (cab.senha) qs.set('senha', cab.senha);
        if (cab.id_convenio) qs.set('id_convenio', String(cab.id_convenio));
        onClose();
        navigate(`/autorizacoes/itens?${qs.toString()}`);
    };

    const handleOpenExecucoes = () => {
        const qs = new URLSearchParams();
        const filtroGuia = cab.guia || cab.senha;
        if (filtroGuia) qs.set('guia', filtroGuia);
        if (cab.id_convenio) qs.set('id_convenio', String(cab.id_convenio));
        onClose();
        navigate(`/faturamento/execucoes?${qs.toString()}`);
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            onClick={onClose}
        >
            <div
                className="bg-slate-900 border border-slate-700/80 rounded-xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4 bg-slate-950/60">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className={`p-2 rounded-lg ${isSolicitacao ? 'bg-sky-500/15 text-sky-400' : 'bg-emerald-500/15 text-emerald-400'}`}>
                            {isSolicitacao ? <FileText size={20} /> : <CheckCircle size={20} />}
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h2 className="text-lg font-bold text-slate-100">
                                    {isSolicitacao ? 'Itens da Solicitação' : 'Itens da Guia / Autorização'}
                                </h2>
                                <OrigemBadge origem={cab.origem} />
                                <StatusGuiaBadge
                                    status={cab.status}
                                    qtdeSolicitada={totalSolicitado}
                                    sessoesAutorizadas={totalAutorizado}
                                />
                            </div>
                            <p className="text-xs text-slate-400 font-mono truncate mt-0.5">
                                {cab.guia ? `Guia Nº ${cab.guia}` : 'Sem nº guia'}
                                {cab.senha ? ` · Senha: ${cab.senha}` : ''}
                                {cab.guia_prestador && String(cab.guia_prestador) !== String(cab.guia)
                                    ? ` · Nº Prestador: ${cab.guia_prestador}`
                                    : ''}
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
                        title="Fechar"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Cabeçalho da Solicitação / Autorização */}
                <div className="px-6 py-3.5 bg-slate-900/80 border-b border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="bg-slate-950/50 border border-slate-800/80 rounded-lg p-2.5">
                        <div className="text-slate-500 uppercase text-[10px] font-semibold">Paciente / Carteirinha</div>
                        <div className="text-slate-100 font-semibold truncate mt-0.5" title={cab.paciente}>
                            {cab.paciente || '—'}
                        </div>
                        <div className="text-slate-400 font-mono text-[11px] truncate">
                            {cab.carteirinha || cab.codigo_beneficiario || 'Sem carteirinha'}
                            {cab.cns ? ` · CNS ${cab.cns}` : ''}
                        </div>
                    </div>

                    <div className="bg-slate-950/50 border border-slate-800/80 rounded-lg p-2.5">
                        <div className="text-slate-500 uppercase text-[10px] font-semibold">Convênio / Identificadores</div>
                        <div className="text-slate-100 font-semibold truncate mt-0.5">
                            {cab.nome_convenio || (cab.id_convenio ? `Convênio #${cab.id_convenio}` : '—')}
                            {cab.registro_ans ? <span className="text-slate-500 font-mono text-[10px] ml-1">(ANS {cab.registro_ans})</span> : null}
                        </div>
                        <div className="text-slate-400 font-mono text-[11px] truncate">
                            Senha: <span className="text-cyan-300">{cab.senha || '—'}</span>
                            {cab.cid ? ` · CID ${cab.cid}` : ''}
                        </div>
                    </div>

                    <div className="bg-slate-950/50 border border-slate-800/80 rounded-lg p-2.5">
                        <div className="text-slate-500 uppercase text-[10px] font-semibold">Datas</div>
                        <div className="text-slate-300 mt-0.5">
                            Solicit.: <span className="font-mono text-slate-100">{formatDate(cab.data_solicitacao) || '—'}</span>
                        </div>
                        <div className="text-slate-300">
                            {isSolicitacao ? (
                                <>Autoriz.: <span className="font-mono text-slate-100">{formatDate(cab.data_autorizacao) || '—'}</span></>
                            ) : (
                                <>
                                    Autoriz.: <span className="font-mono text-slate-100">{formatDate(cab.data_autorizacao) || '—'}</span>
                                    {' · '}Val.: <span className="font-mono text-slate-100">{formatDate(cab.validade) || '—'}</span>
                                </>
                            )}
                        </div>
                    </div>

                    <div className="bg-slate-950/50 border border-slate-800/80 rounded-lg p-2.5">
                        <div className="text-slate-500 uppercase text-[10px] font-semibold">Resumo Quantidades</div>
                        <div className="flex items-center gap-3 mt-1 font-mono">
                            <div>
                                <span className="text-slate-500 text-[10px] block">Itens</span>
                                <span className="text-slate-100 font-bold text-sm">{itens.length}</span>
                            </div>
                            <div>
                                <span className="text-slate-500 text-[10px] block">Solic.</span>
                                <span className="text-slate-200 font-bold text-sm">{totalSolicitado}</span>
                            </div>
                            <div>
                                <span className="text-slate-500 text-[10px] block">Autoriz.</span>
                                <span className="text-emerald-400 font-bold text-sm">{totalAutorizado}</span>
                            </div>
                            {!isSolicitacao && (
                                <>
                                    <div>
                                        <span className="text-slate-500 text-[10px] block">Exec.</span>
                                        <span className="text-sky-400 font-bold text-sm">{totalRealizado}</span>
                                    </div>
                                    <div>
                                        <span className="text-slate-500 text-[10px] block">Saldo</span>
                                        <span className={`font-bold text-sm ${saldoTotal > 0 ? 'text-emerald-400' : saldoTotal < 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                                            {saldoTotal}
                                        </span>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {cab.observacao && (
                    <div className="px-6 py-2 bg-amber-500/5 border-b border-slate-800 text-xs text-amber-200/90">
                        <span className="font-semibold text-amber-400 mr-1.5">Observação do Portal:</span>
                        {cab.observacao}
                    </div>
                )}

                {/* Abas internas quando Autorização (Itens da Guia vs Sessões Executadas) */}
                {!isSolicitacao && (
                    <div className="px-6 pt-2.5 border-b border-slate-800 flex items-center gap-4 bg-slate-900/50">
                        <button
                            onClick={() => setAbaInterna('itens')}
                            className={`pb-2 text-xs font-semibold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-1.5 ${
                                abaInterna === 'itens'
                                    ? 'border-primary text-primary'
                                    : 'border-transparent text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            <Layers size={14} /> Itens da Guia ({itens.length})
                        </button>
                        <button
                            onClick={() => setAbaInterna('execucoes')}
                            className={`pb-2 text-xs font-semibold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-1.5 ${
                                abaInterna === 'execucoes'
                                    ? 'border-primary text-primary'
                                    : 'border-transparent text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            <Activity size={14} /> Sessões Executadas ({totalExecucoes})
                        </button>
                    </div>
                )}

                {/* Corpo rolável */}
                <div className="flex-1 overflow-y-auto p-6">
                    {error && (
                        <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                            <AlertTriangle size={15} className="shrink-0 text-rose-400" />
                            <span>{error}</span>
                        </div>
                    )}

                    {loading && itens.length === 0 ? (
                        <div className="py-12 text-center text-slate-400 text-sm">Carregando itens...</div>
                    ) : abaInterna === 'itens' ? (
                        <div className="border border-slate-800 rounded-lg overflow-hidden">
                            <table className="w-full text-sm">
                                <thead className="bg-slate-950/70 text-slate-400 text-xs uppercase tracking-wider">
                                    <tr>
                                        <th className="px-4 py-2.5 text-left">Código</th>
                                        <th className="px-4 py-2.5 text-left">Procedimento / Terapia</th>
                                        <th className="px-4 py-2.5 text-right">Qtde Solicitada</th>
                                        <th className="px-4 py-2.5 text-right">Qtde Autorizada</th>
                                        {!isSolicitacao && (
                                            <>
                                                <th className="px-4 py-2.5 text-right">Executadas</th>
                                                <th className="px-4 py-2.5 text-right">Saldo</th>
                                                <th className="px-4 py-2.5 text-left">Validade</th>
                                            </>
                                        )}
                                        <th className="px-4 py-2.5 text-left">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {itens.map((it, idx) => {
                                        const qtSol = Number(it.qtde_solicitada || 0);
                                        const qtAut = Number(it.sessoes_autorizadas || 0);
                                        const qtExec = Number(it.sessoes_realizadas || 0);
                                        const saldoIt = Number(it.saldo ?? (qtAut - qtExec));
                                        const parcial = qtSol > 0 && qtAut > 0 && qtAut < qtSol;
                                        return (
                                            <tr key={it.id || idx} className="hover:bg-slate-800/40 transition-colors">
                                                <td className="px-4 py-3 font-mono text-xs text-cyan-300 whitespace-nowrap">
                                                    {it.codigo_terapia || '—'}
                                                </td>
                                                <td className="px-4 py-3 text-slate-100 font-medium">
                                                    {it.nome_terapia || 'Procedimento não especificado'}
                                                </td>
                                                <td className="px-4 py-3 text-right font-mono text-slate-300">
                                                    {qtSol}
                                                </td>
                                                <td className="px-4 py-3 text-right font-mono">
                                                    <span className={`font-bold ${parcial ? 'text-amber-300' : qtAut > 0 ? 'text-emerald-400' : 'text-slate-400'}`}>
                                                        {qtAut}
                                                    </span>
                                                    {parcial && (
                                                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[9px] font-semibold uppercase">
                                                            Parcial
                                                        </span>
                                                    )}
                                                </td>
                                                {!isSolicitacao && (
                                                    <>
                                                        <td className="px-4 py-3 text-right font-mono text-sky-300">
                                                            {qtExec}
                                                            {Number(it.sessoes_a_confirmar || 0) > 0 && (
                                                                <span className="text-[10px] text-amber-400 ml-1" title="Sessões agendadas a confirmar">
                                                                    (+{it.sessoes_a_confirmar})
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className={`px-4 py-3 text-right font-mono font-bold ${
                                                            saldoIt > 0 ? 'text-emerald-400' : saldoIt < 0 ? 'text-rose-400' : 'text-slate-400'
                                                        }`}>
                                                            {saldoIt}
                                                        </td>
                                                        <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap font-mono">
                                                            {formatDate(it.validade) || formatDate(cab.validade) || '—'}
                                                        </td>
                                                    </>
                                                )}
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <StatusGuiaBadge
                                                        status={it.status || it.status_guia}
                                                        qtdeSolicitada={qtSol}
                                                        sessoesAutorizadas={qtAut}
                                                    />
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {itens.length === 0 && (
                                        <tr>
                                            <td colSpan={isSolicitacao ? 5 : 8} className="px-4 py-8 text-center text-slate-400 text-xs">
                                                Nenhum item encontrado para este registro.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="border border-slate-800 rounded-lg overflow-hidden">
                            <table className="w-full text-sm">
                                <thead className="bg-slate-950/70 text-slate-400 text-xs uppercase tracking-wider">
                                    <tr>
                                        <th className="px-4 py-2.5 text-left">Data / Hora</th>
                                        <th className="px-4 py-2.5 text-left">Procedimento</th>
                                        <th className="px-4 py-2.5 text-left">Profissional</th>
                                        <th className="px-4 py-2.5 text-left">Status</th>
                                        <th className="px-4 py-2.5 text-left">Lote Faturamento</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {execucoes.map((ex) => (
                                        <tr key={ex.id_agendamento} className="hover:bg-slate-800/40">
                                            <td className="px-4 py-2.5 font-mono text-xs text-slate-200 whitespace-nowrap">
                                                {formatDate(ex.data)} {ex.hora_inicio ? `às ${ex.hora_inicio}` : ''}
                                            </td>
                                            <td className="px-4 py-2.5 text-xs">
                                                <span className="font-mono text-cyan-300 mr-1.5">{ex.codigo_procedimento || '—'}</span>
                                                <span className="text-slate-200">{ex.nome_procedimento || ''}</span>
                                            </td>
                                            <td className="px-4 py-2.5 text-xs text-slate-300">
                                                {ex.nome_profissional || '—'}
                                            </td>
                                            <td className="px-4 py-2.5 text-xs">
                                                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[11px] font-medium">
                                                    {ex.status}
                                                </span>
                                            </td>
                                            <td className="px-4 py-2.5 text-xs font-mono">
                                                {ex.faturamento?.id_lote ? (
                                                    <button
                                                        onClick={() => {
                                                            onClose();
                                                            navigate(`/faturamento/lotes/${ex.faturamento.id_lote}/itens`);
                                                        }}
                                                        className="text-indigo-300 hover:text-indigo-200 underline"
                                                    >
                                                        Lote #{ex.faturamento.numero_lote || ex.faturamento.id_lote}
                                                    </button>
                                                ) : (
                                                    <span className="text-slate-500">Aguardando lote</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                    {execucoes.length === 0 && (
                                        <tr>
                                            <td colSpan={5} className="px-4 py-8 text-center text-slate-400 text-xs">
                                                Nenhuma sessão executada vinculada a esta guia até o momento.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-3.5 border-t border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 flex-wrap">
                        {!isSolicitacao && (
                            <>
                                <Button size="sm" variant="secondary" onClick={handleOpenAutorizacaoItens}>
                                    <Layers size={14} className="mr-1.5" /> Abrir em Autorização Itens
                                    <ExternalLink size={12} className="ml-1.5 opacity-70" />
                                </Button>
                                <Button size="sm" variant="secondary" onClick={handleOpenExecucoes}>
                                    <Activity size={14} className="mr-1.5" /> Ver em Execuções ({totalExecucoes})
                                    <ExternalLink size={12} className="ml-1.5 opacity-70" />
                                </Button>
                            </>
                        )}
                    </div>
                    <Button size="sm" variant="ghost" onClick={onClose}>
                        Fechar
                    </Button>
                </div>
            </div>
        </div>
    );
}
