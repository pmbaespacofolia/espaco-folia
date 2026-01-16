
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Registration, Corporation } from '../types';
import { WEEKDAYS_MAP, BAILINHO_DATE } from '../constants';

// --- Helper para carregar imagem da pasta public ---
const getBase64FromUrl = async (url: string): Promise<string> => {
  try {
    const res = await fetch(url);
    
    // Verifica se a resposta foi bem sucedida
    if (!res.ok) throw new Error(`Status ${res.status}`);
    
    // Verifica se é realmente uma imagem (evita carregar HTML de 404 como imagem)
    const contentType = res.headers.get('content-type');
    if (!contentType || !contentType.startsWith('image/')) {
      throw new Error('O arquivo retornado não é uma imagem válida');
    }

    const blob = await res.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch (error) {
    console.warn(`Imagem ignorada no PDF (${url}):`, error);
    return ''; // Retorna vazio para o fallback visual assumir
  }
};

// --- Helper para obter dimensões originais da imagem (Novo) ---
const getImageDimensions = (base64: string): Promise<{ width: number; height: number }> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      // Se a imagem estiver corrompida, retorna 0 para ativar o fallback
      resolve({ width: 0, height: 0 });
    };
    img.src = base64;
  });
};

// --- Lógica de Ordenação Hierárquica ---
const RANK_WEIGHTS: Record<string, number> = {
  'CEL': 1, 'TC': 2, 'MAJ': 3, 'CAP': 4, '1º TEN': 5,
  'ST': 6, 'SGT': 7, 'CB': 8, 'SD': 9
};

const getRankWeight = (posto: string) => {
  const base = posto.split(' ')[0]; 
  if (posto.startsWith('1º TEN')) return RANK_WEIGHTS['1º TEN'];
  return RANK_WEIGHTS[base] || 99;
};

const hierarchicalSort = (a: Registration, b: Registration) => {
  const weightA = getRankWeight(a.userPosto);
  const weightB = getRankWeight(b.userPosto);
  if (weightA !== weightB) return weightA - weightB;
  return a.userName.localeCompare(b.userName);
};

// --- Funções Auxiliares ---

const generateDocId = () => {
  return Math.random().toString(36).substring(2, 10).toUpperCase() + 
         Math.random().toString(36).substring(2, 6).toUpperCase();
};

const formatDate = (date: Date) => {
  return date.toLocaleString('pt-BR');
};

const formatPosto = (posto: string, corp: Corporation) => {
  const cleanPosto = posto.replace(/\s(PM|BM)$/i, '');
  return `${cleanPosto} ${corp}`;
};

// Agora é ASYNC porque precisa esperar a imagem carregar
const drawPDFHeader = async (doc: jsPDF, title: string, eventName: string, subtitle: string, corp: Corporation | 'BAILINHO') => {
  const pageWidth = doc.internal.pageSize.getWidth();
  const docId = generateDocId();
  const generationDate = formatDate(new Date());

  // Configuração de Cores
  let headerBg = '#000000'; // PM: Preto
  let headerText = '#FFFFFF';
  let accentColor = '#FFD700'; // Dourado
  let logoUrl = '/pmba.png'; // Caminho na pasta public

  if (corp === 'BM') {
    headerBg = '#b91c1c'; // Vermelho
    accentColor = '#FFFFFF';
    logoUrl = '/cbmba.png';
  }
  if (corp === 'BAILINHO') {
    headerBg = '#db2777'; // Rosa
    accentColor = '#FFFFFF';
    logoUrl = '/pmba.png'; // Usa PM como padrão se não tiver logo específico
  }

  // --- Fundo do Cabeçalho ---
  // Aumentado altura de 45 para 52 para acomodar a descida do texto
  doc.setFillColor(headerBg);
  doc.rect(0, 0, pageWidth, 52, 'F');

  // --- Dados de Auditoria ---
  doc.setTextColor(255, 255, 255);
  doc.setFont('courier', 'normal'); 
  doc.setFontSize(8);
  doc.text(`DOC ID: ${docId}`, 10, 8);
  
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(`Gerado em: ${generationDate}`, 10, 13);

  // --- Logo e Título Central ---
  const fixedHeight = 16; // Altura fixa em mm
  const logoY = 5; 
  
  // Carrega a imagem dinamicamente
  const imgData = await getBase64FromUrl(logoUrl);

  if (imgData) {
    try {
      // 1. Obtém as dimensões originais da imagem carregada
      const dims = await getImageDimensions(imgData);
      
      // 2. Calcula a largura proporcional (apenas se a imagem for válida)
      let proportionalWidth = fixedHeight; 
      
      if (dims.width > 0 && dims.height > 0) {
        const ratio = dims.width / dims.height;
        proportionalWidth = fixedHeight * ratio;
        
        // 3. Centraliza horizontalmente usando a nova largura
        const logoX = (pageWidth / 2) - (proportionalWidth / 2);

        // Desenha com a largura calculada e altura fixa
        doc.addImage(imgData, 'PNG', logoX, logoY, proportionalWidth, fixedHeight);
      } else {
        throw new Error("Dimensões inválidas (imagem corrompida ou vazia)");
      }

    } catch (e) {
      // Fallback: desenha circulo se der erro na imagem
      doc.setFillColor(accentColor);
      doc.circle(pageWidth / 2, logoY + 8, 8, 'F');
      
      // Opcional: Escreve uma sigla
      doc.setTextColor(0,0,0);
      doc.setFontSize(6);
      doc.text("LOGO", pageWidth/2, logoY+9, { align: 'center' });
    }
  } else {
     // Fallback visual se não achar o arquivo
     doc.setFillColor(accentColor);
     doc.circle(pageWidth / 2, logoY + 8, 8, 'F');
     doc.setTextColor(0, 0, 0);
     doc.setFontSize(6);
     doc.text(corp === 'BM' ? 'CBMBA' : 'PMBA', pageWidth / 2, logoY + 9, { align: 'center' });
  }

  // Título Principal (Descido de 26 para 31)
  doc.setTextColor(headerText);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(title.toUpperCase(), pageWidth / 2, 31, { align: 'center' });
  
  // Nome do Evento (Descido de 33 para 38)
  doc.setFontSize(14);
  doc.text(eventName.toUpperCase(), pageWidth / 2, 38, { align: 'center' });

  // Subtítulo (Descido de 40 para 45)
  doc.setFontSize(11);
  doc.setTextColor(accentColor);
  doc.text(subtitle.toUpperCase(), pageWidth / 2, 45, { align: 'center' });

  // Reset cor texto
  doc.setTextColor(0, 0, 0);
};

// --- Funções Exportadas (Agora ASYNC) ---

export const generateDailyListPDF = async (
  corp: Corporation, 
  venueId: 'ONDINA' | 'AFLITOS', 
  day: string, 
  allRegistrations: Registration[],
  eventName: string = 'CAMAROTE PMBA', 
  year: number = 2026
) => {
  const doc = new jsPDF();
  const corpName = corp === 'PM' ? 'POLÍCIA MILITAR DA BAHIA' : 'CORPO DE BOMBEIROS MILITAR DA BAHIA';
  const venueLabel = venueId; 
  const subTitle = `${venueLabel} - DIA: ${day} (${WEEKDAYS_MAP[day].toUpperCase()})`;

  // Espera desenhar o header (carregar imagem)
  await drawPDFHeader(doc, corpName, `${eventName}`, subTitle, corp);
  
  const winners = allRegistrations
    .filter(r => r.userCorporation === corp && r.venue === venueId && r.day === day && r.isWinner)
    .sort(hierarchicalSort);

  const tableData = winners.map((r) => [
    formatPosto(r.userPosto, r.userCorporation),
    r.userName.toUpperCase(),
    r.userId
  ]);

  autoTable(doc, {
    startY: 60, // Ajustado para não bater no cabeçalho maior
    head: [['POSTO/GRAD.', 'NOME', 'MATRÍCULA']],
    body: tableData,
    theme: 'grid',
    headStyles: { 
      fillColor: corp === 'PM' ? '#000000' : '#b91c1c', 
      halign: 'center',
      fontStyle: 'bold',
      fontSize: 10,
      textColor: '#FFFFFF'
    },
    styles: { 
      fontSize: 10,
      cellPadding: 1,
      valign: 'middle',
      lineColor: [200, 200, 200],
      lineWidth: 0.1
    },
    columnStyles: { 
      0: { cellWidth: 40 }, 
      1: { cellWidth: 'auto' }, 
      2: { cellWidth: 40, halign: 'center' } 
    },
    alternateRowStyles: { fillColor: [245, 245, 245] },
    margin: { top: 60 } // Ajustado margem
  });

  doc.save(`LISTA_${corp}_${venueId}_${day.replace('/', '-')}_${year}.pdf`);
};

export const generateBailinhoListPDF = async (allRegistrations: Registration[]) => {
  const doc = new jsPDF();
  const subTitle = `AFLITOS - ${BAILINHO_DATE}`;
  
  await drawPDFHeader(doc, 'PMBA & CBMBA', 'ESPAÇO FOLIA - BAILINHO INFANTIL', subTitle, 'BAILINHO');

  const winners = allRegistrations
    .filter(r => r.isBailinhoWinner)
    .sort(hierarchicalSort);

  const tableData = winners.map((r) => [
    formatPosto(r.userPosto, r.userCorporation),
    r.userName.toUpperCase(),
    r.userId,
    r.userCorporation
  ]);

  autoTable(doc, {
    startY: 60, // Ajustado para não bater no cabeçalho maior
    head: [['POSTO/GRAD.', 'NOME', 'MATRÍCULA', 'CORP.']],
    body: tableData,
    theme: 'grid',
    headStyles: { 
      fillColor: '#db2777',
      halign: 'center',
      fontStyle: 'bold',
      fontSize: 10
    },
    styles: { 
      fontSize: 10, 
      cellPadding: 1,
      valign: 'middle'
    },
    columnStyles: { 
      0: { cellWidth: 40 }, 
      1: { cellWidth: 'auto' },
      2: { cellWidth: 40, halign: 'center' }, 
      3: { cellWidth: 20, halign: 'center' } 
    },
    alternateRowStyles: { fillColor: [255, 240, 245] },
    margin: { top: 60 } // Ajustado margem
  });

  doc.save(`LISTA_BAILINHO_${BAILINHO_DATE.replace('/', '-')}.pdf`);
};
