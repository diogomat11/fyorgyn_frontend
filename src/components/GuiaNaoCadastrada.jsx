import React from 'react';
import { AlertTriangle } from 'lucide-react';

// Guia do agendamento que não está na base_guias do tenant (ex.: número que veio
// importado do portal). O backend manda `guia_cadastrada`; em payload sem o campo
// (cache de antes / backend antigo) o cadastro é inferido do saldo/captura da guia.
export const guiaNaoCadastrada = (agenda) => !!agenda?.numero_guia && (
    agenda.guia_cadastrada === false
    || (agenda.guia_cadastrada === undefined && agenda.saldo_guia == null && agenda.timestamp_captura == null)
);

const GuiaNaoCadastradaIcon = () => (
    <div className="relative cursor-help shrink-0 group">
        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
        <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 hidden group-hover:block bg-amber-950/90 text-amber-200 text-[10px] px-2 py-1 rounded shadow-xl border border-amber-600/50 whitespace-nowrap z-30 font-medium">
            Guia não cadastrada ou digitada incorretamente
        </div>
    </div>
);

export default GuiaNaoCadastradaIcon;
