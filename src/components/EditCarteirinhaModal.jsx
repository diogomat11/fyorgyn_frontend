import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { X, Save } from 'lucide-react';
import { maskCarteirinha, validateCarteirinha, validateCarteirinhaByConvenio, maskCodigoBeneficiario, maskSulamerica, maskNumerics } from '../utils/formatters';
import Button from './ui/Button';
import { Input, Select } from './ui/Input';
import Card from './ui/Card';

export default function EditCarteirinhaModal({ carteirinha, convenios = [], onClose, onSave }) {
    const [formData, setFormData] = useState({
        carteirinha: '',
        paciente: '',
        id_paciente: '',
        codigo_beneficiario: '',
        cid: '',
        cns: '',
        validade_carteirinha: '',
        status: 'ativo',
        id_convenio: ''
    });
    const [loading, setLoading] = useState(false);

    // O convênio vem do próprio registro; se a lista do usuário não o incluir
    // (permissão), ele entra como opção extra para o valor não aparecer vazio
    const opcoesConvenio = React.useMemo(() => {
        const atual = convenios.find(c => String(c.id_convenio) === String(formData.id_convenio));
        if (formData.id_convenio && !atual) {
            return [...convenios, { id_convenio: formData.id_convenio, nome: `Convênio #${formData.id_convenio}` }];
        }
        return convenios;
    }, [convenios, formData.id_convenio]);

    const convenioSelecionado = opcoesConvenio.find(c => String(c.id_convenio) === String(formData.id_convenio));

    const isIpasgoSelected = (id) => {
        if (!id) return false;
        return (convenioSelecionado?.nome || '').toLowerCase().includes('ipasgo');
    };

    const handleCarteirinhaFormat = (value, id_convenio) => {
        if (!id_convenio) return value;
        const selected = convenios.find(c => c.id_convenio.toString() === id_convenio.toString());
        if (!selected) return value;

        const nome = (selected.nome || '').toLowerCase();
        if (selected.digitos_carteirinha === null || selected.digitos_carteirinha === undefined) {
            return value;
        }

        if (selected.digitos_carteirinha === 21) {
            return maskCarteirinha(value);
        } else if (nome.includes('sulamerica')) {
            return maskSulamerica(value);
        }
        return maskNumerics(value, selected.digitos_carteirinha);
    };

    useEffect(() => {
        if (carteirinha) {
            setFormData({
                carteirinha: carteirinha.carteirinha,
                paciente: carteirinha.paciente,
                id_paciente: carteirinha.id_paciente || '',
                codigo_beneficiario: carteirinha.codigo_beneficiario || '',
                cid: carteirinha.cid || '',
                cns: carteirinha.cns || '',
                validade_carteirinha: carteirinha.validade_carteirinha ? String(carteirinha.validade_carteirinha).slice(0, 10) : '',
                status: carteirinha.status || 'ativo',
                id_convenio: carteirinha.id_convenio ? String(carteirinha.id_convenio) : ''
            });
        }
    }, [carteirinha]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        const selectedConv = convenios?.find(c => c.id_convenio.toString() === formData.id_convenio?.toString());

        if (!validateCarteirinhaByConvenio(formData.carteirinha, selectedConv)) {
            const digitos = selectedConv?.digitos_carteirinha;
            if (digitos === 21) {
                alert("Carteirinha inválida! Deve conter 21 caracteres");
            } else {
                alert(`Carteirinha inválida! Deve conter ${digitos} dígitos para o convênio ${selectedConv?.nome || ''}.`);
            }
            return;
        }

        if (formData.cns && formData.cns.replace(/\D/g, '').length !== 15) {
            alert('O CNS (Cartão Nacional de Saúde) deve conter exatamente 15 dígitos numéricos (ou ficar em branco).');
            return;
        }

        setLoading(true);
        try {
            const payload = {
                carteirinha: formData.carteirinha,
                paciente: formData.paciente,
                id_paciente: formData.id_paciente || null,
                codigo_beneficiario: formData.codigo_beneficiario ? formData.codigo_beneficiario : null,
                cid: formData.cid || null,
                cns: formData.cns ? formData.cns.replace(/\D/g, '') : null,
                validade_carteirinha: formData.validade_carteirinha || null,
                status: formData.status,
                id_convenio: formData.id_convenio ? parseInt(formData.id_convenio, 10) : carteirinha.id_convenio
            };
            await api.put(`/carteirinhas/${carteirinha.id}`, payload);
            onSave();
            onClose();
        } catch (error) {
            alert("Erro ao salvar: " + (error.response?.data?.detail || error.message));
        } finally {
            setLoading(false);
        }
    };

    if (!carteirinha) return null;

    return (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 backdrop-blur-sm p-4">
            <Card className="max-w-md w-full max-h-[90vh] overflow-y-auto">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="text-xl font-bold text-text-primary">Editar Carteirinha</h3>
                    <button onClick={onClose} className="text-text-secondary hover:text-text-primary transition-colors">
                        <X size={24} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-text-secondary mb-1">Convênio</label>
                        <Select
                            value={formData.id_convenio}
                            onChange={e => setFormData({ ...formData, id_convenio: e.target.value })}
                            required
                        >
                            <option value="">Selecione o convênio</option>
                            {opcoesConvenio.map(c => (
                                <option key={c.id_convenio} value={c.id_convenio}>{c.nome}</option>
                            ))}
                        </Select>
                        <p className="mt-1 text-[11px] text-text-secondary/60">
                            Mudar o convênio revalida o código do beneficiário (IPASGO) no salvar.
                        </p>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-text-secondary mb-1">Carteirinha</label>
                        <Input
                            type="text"
                            value={formData.carteirinha}
                            onChange={e => setFormData({ ...formData, carteirinha: handleCarteirinhaFormat(e.target.value, formData.id_convenio) })}
                            required
                            maxLength={25}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-text-secondary mb-1">Paciente</label>
                        <Input
                            type="text"
                            value={formData.paciente}
                            onChange={e => setFormData({ ...formData, paciente: e.target.value })}
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-secondary mb-1">ID Paciente</label>
                            <Input
                                type="text"
                                value={formData.id_paciente}
                                onChange={e => setFormData({ ...formData, id_paciente: e.target.value })}
                                placeholder="123"
                            />
                        </div>
                        {isIpasgoSelected(formData.id_convenio) && (
                            <div>
                                <label className="block text-sm font-medium text-text-secondary mb-1">Código do Paciente no Convênio *</label>
                                <Input
                                    type="text"
                                    value={formData.codigo_beneficiario}
                                    onChange={e => setFormData({ ...formData, codigo_beneficiario: maskCodigoBeneficiario(e.target.value) })}
                                    placeholder="1180507-2"
                                    required
                                />
                            </div>
                        )}
                    </div>

                    {/* CID do Paciente */}
                    <div>
                        <label className="block text-sm font-medium text-text-secondary mb-1">
                            CID do Paciente
                            <span className="ml-1 text-xs text-text-secondary/60">(usado na autorização IPASGO)</span>
                        </label>
                        <Input
                            type="text"
                            value={formData.cid}
                            onChange={e => setFormData({ ...formData, cid: e.target.value.toUpperCase() })}
                            placeholder="Ex: F84.0"
                            maxLength={10}
                        />
                    </div>

                    {/* Campos TISS do Beneficiário (0127 / captura gradual E7) */}
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-secondary mb-1">
                                CNS <span className="text-xs text-text-secondary/60">(TISS, 15 díg.)</span>
                            </label>
                            <Input
                                type="text"
                                inputMode="numeric"
                                value={formData.cns}
                                onChange={e => setFormData({ ...formData, cns: e.target.value.replace(/\D/g, '').slice(0, 15) })}
                                placeholder="Opcional (15 dígitos)"
                                maxLength={15}
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-secondary mb-1">
                                Validade Carteirinha
                            </label>
                            <Input
                                type="date"
                                value={formData.validade_carteirinha}
                                onChange={e => setFormData({ ...formData, validade_carteirinha: e.target.value })}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-text-secondary mb-1">Status</label>
                        <Select
                            value={formData.status}
                            onChange={e => setFormData({ ...formData, status: e.target.value })}
                        >
                            <option value="ativo">Ativo</option>
                            <option value="inativo">Inativo</option>
                        </Select>
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-border mt-6">
                        <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
                        <Button type="submit" isLoading={loading}>
                            <Save size={16} className="mr-2" /> Salvar
                        </Button>
                    </div>
                </form>
            </Card>
        </div>
    );
}
