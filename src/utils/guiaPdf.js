import api from '../services/api';

// Chave do PDF oficial da guia IPASGO no Storage da hub — o mesmo formato que o
// worker gera (infra/supabase_store.chave_pdf_guia) e que /guias/anexos/view serve.
export const chavePdfGuiaIpasgo = (numeroGuia) =>
    `ipasgo_guias/${String(numeroGuia).trim()}/guia_${String(numeroGuia).trim()}.pdf`;

// Com responseType 'blob', o corpo do erro também vem como Blob: lê o `detail`.
const detalheDoErro = async (error) => {
    const data = error?.response?.data;
    if (data instanceof Blob) {
        try {
            return JSON.parse(await data.text())?.detail;
        } catch {
            return null;
        }
    }
    return data?.detail;
};

/**
 * Abre o PDF oficial da guia IPASGO em nova aba, para o usuário imprimir na
 * própria impressora. O PDF é baixado do portal e armazenado na hub pela OP12
 * (disparada pela importação da guia); este botão NÃO cria job. Se o PDF ainda
 * não foi armazenado, avisa para importar/atualizar a guia.
 *
 * `temSenha: false` (guia autorizada sem senha): a hub só armazena o PDF na
 * importação quando a guia já tem senha — importar de novo não resolveria, então
 * o aviso orienta a importar depois que a guia receber a senha.
 */
export const abrirPdfGuiaIpasgo = async (numeroGuia, { temSenha = true } = {}) => {
    const guia = String(numeroGuia || '').trim();
    if (!guia) {
        alert('Guia sem número — não é possível abrir o PDF.');
        return;
    }

    // Aberta dentro do gesto do clique (bloqueador de popups); o conteúdo entra depois.
    const aba = window.open('', '_blank');
    try {
        const resp = await api.get('/guias/anexos/view', {
            params: { storage_key: chavePdfGuiaIpasgo(guia), nome: `guia_${guia}.pdf` },
            responseType: 'blob',
        });
        const url = URL.createObjectURL(new Blob([resp.data], { type: 'application/pdf' }));
        if (aba) {
            aba.location.href = url;
        } else {
            window.open(url, '_blank');
        }
    } catch (error) {
        if (aba) aba.close();
        if (error?.response?.status === 404 && !temSenha) {
            alert(`Guia ${guia}: guia ainda sem senha. A hub só armazena o PDF da guia na importação (OP11) quando ela já tem senha; quando a guia receber a senha, importe ou atualize para disponibilizar o PDF.`);
            return;
        }
        const detail = await detalheDoErro(error);
        alert(`Guia ${guia}: ${detail || 'falha ao abrir o PDF da guia.'}`);
    }
};
