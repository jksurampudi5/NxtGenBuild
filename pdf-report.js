// Customer-ready multi-page PDF report generator for NxtGen Build (jsPDF + AutoTable)
(() => {
  function loadLogoDataUrl() {
    return new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 200;
          canvas.height = img.naturalHeight || 80;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } catch (e) {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = 'Logo.png';
    });
  }

  async function buildPdfDoc(sections, state) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      throw new Error('jsPDF library is not loaded. Check internet connection or use Print.');
    }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const stats = window.PDIStorage.computeDashboardStats(sections, state);
    const logoData = await loadLogoDataUrl();
    const tower = state.meta.tower || 'TOWER A';
    const flat = state.meta.flat || 'F05';
    const date = state.meta.date || new Date().toISOString().slice(0, 10);
    const inspector = state.meta.inspector || 'Assigned QC Inspector';

    // PAGE 1: COVER
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, 42, 'F');

    if (logoData) {
      doc.addImage(logoData, 'PNG', 14, 8, 26, 26);
    }

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.setFont(undefined, 'bold');
    doc.text('NxtGen Build', 46, 18);
    doc.setFontSize(11);
    doc.setFont(undefined, 'normal');
    doc.text('Predelivery Inspection & Handover Report', 46, 26);
    doc.setFontSize(9.5);
    doc.setTextColor(148, 163, 184);
    doc.text('PROJECT: VERTEX 33 WEST  |  171-POINT FLAT HANDOVER & SNAG REGISTER', 46, 33);

    // Project Info Box
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    doc.text('Property & Inspection Details', 14, 54);

    doc.autoTable({
      startY: 58,
      theme: 'grid',
      styles: { fontSize: 9.5, cellPadding: 3 },
      headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
      body: [
        ['Project Name', 'VERTEX 33 WEST', 'Tower', tower],
        ['Flat Number', flat, 'Inspection Date', date],
        ['Inspector', inspector, 'Completion', `${stats.answered} / ${stats.totalPoints} (${stats.percent}%)`]
      ]
    });

    // Overall Inspection Summary
    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    doc.text('Overall Inspection Summary', 14, doc.lastAutoTable.finalY + 12);

    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 16,
      theme: 'grid',
      styles: { fontSize: 9.5, cellPadding: 3, halign: 'center' },
      headStyles: { fillColor: [30, 64, 175], textColor: [255, 255, 255] },
      head: [['Total Points', 'Answered', 'OK', 'NOK (Snags)', 'NA', 'Remaining']],
      body: [[stats.totalPoints, stats.answered, stats.ok, stats.nok, stats.na, stats.remaining]]
    });

    // Room-wise Status Summary
    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    doc.text('Room-Wise Inspection Progress', 14, doc.lastAutoTable.finalY + 12);

    const roomRows = sections.map(sec => {
      const r = window.PDIStorage.getRoomStatus(sec, state);
      return [`${sec.number}. ${sec.title}`, r.total, r.ok, r.nok, r.na, r.status.toUpperCase()];
    });

    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 16,
      theme: 'striped',
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
      head: [['Room / Area', 'Items', 'OK', 'NOK', 'NA', 'Status']],
      body: roomRows
    });

    // FOLLOWING PAGES: ROOM-WISE CHECKLIST
    sections.forEach(sec => {
      doc.addPage();
      doc.setFontSize(13);
      doc.setFont(undefined, 'bold');
      doc.setTextColor(30, 64, 175);
      doc.text(`${sec.number}. ${sec.title}`, 14, 18);

      const rows = sec.items.map(item => {
        const entry = state.items[item.sno] || {};
        const status = entry.status || 'Pending';
        const details = [];
        if (entry.snagId) details.push(`Snag ID: ${entry.snagId}`);
        if (entry.location) details.push(`Loc: ${entry.location}`);
        if (entry.remarks) details.push(entry.remarks);
        if (entry.photos && entry.photos.length) details.push(`[${entry.photos.length} photo(s) attached]`);
        return [
          `#${item.sno}`,
          `${item.point}\n${item.criteria}`,
          status,
          details.join(' | ') || '—'
        ];
      });

      doc.autoTable({
        startY: 23,
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 2.5, overflow: 'linebreak', valign: 'top' },
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
        columnStyles: {
          0: { cellWidth: 12 },
          1: { cellWidth: 94 },
          2: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
          3: { cellWidth: 56 }
        },
        head: [['No.', 'Inspection Point & Criteria', 'Status', 'Remarks / Snag ID / Location']],
        body: rows,
        didParseCell: data => {
          if (data.section === 'body' && data.column.index === 2) {
            if (data.cell.raw === 'OK') data.cell.styles.textColor = [21, 128, 61];
            else if (data.cell.raw === 'NOK') data.cell.styles.textColor = [185, 28, 28];
            else data.cell.styles.textColor = [100, 116, 139];
          }
        }
      });

      // Render attached snag photos for this room if any
      const photoItems = sec.items.filter(it => state.items[it.sno]?.photos?.length);
      if (photoItems.length) {
        let y = doc.lastAutoTable.finalY + 8;
        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        doc.text('Attached Snag Photographs:', 14, y);
        y += 4;
        let x = 14;
        photoItems.forEach(it => {
          state.items[it.sno].photos.forEach(dataUrl => {
            if (y > 245) { doc.addPage(); y = 20; x = 14; }
            try {
              doc.addImage(dataUrl, 'JPEG', x, y, 42, 32);
              doc.setFontSize(7.5);
              doc.text(`#${it.sno} ${state.items[it.sno].snagId || ''}`, x, y + 36);
              x += 46;
              if (x > 160) { x = 14; y += 42; }
            } catch (e) { /* skip malformed image */ }
          });
        });
      }
    });

    // FINAL PAGES: SNAG REGISTER + QC CLEARANCE + SIGNATURES
    doc.addPage();
    doc.setFontSize(13);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('Outstanding Snag Register', 14, 18);

    const snagRows = [];
    const towerCode = tower.replace('TOWER ', 'T');
    let snagIdx = 0;
    sections.forEach(sec => {
      sec.items.forEach(item => {
        const entry = state.items[item.sno];
        if (entry && entry.status === 'NOK') {
          snagIdx++;
          const id = entry.snagId || `${towerCode}-${flat}-${String(snagIdx).padStart(3, '0')}`;
          snagRows.push([
            id,
            sec.title,
            `#${item.sno} ${item.point}`,
            entry.location || '—',
            entry.remarks || '—',
            entry.qcStatus || 'Pending'
          ]);
        }
      });
    });

    doc.autoTable({
      startY: 23,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2.5, overflow: 'linebreak' },
      headStyles: { fillColor: [185, 28, 28], textColor: [255, 255, 255] },
      head: [['Snag ID', 'Room', 'Inspection Point', 'Exact Location', 'Defect Remarks', 'QC Status']],
      body: snagRows.length ? snagRows : [['—', 'No snags recorded', '—', '—', 'All inspected items OK/NA', 'Clear']]
    });

    const unresolvedSnags = snagRows.filter(r => r[5] !== 'Closed by QC').length;
    const inspectionStatus = stats.allCompleted ? 'Inspection Completed' : 'Inspection In Progress';
    const handoverStatus = (stats.allCompleted && unresolvedSnags === 0 && state.clearance.handoverConfirmed)
      ? 'Property Cleared for Handover'
      : 'Not Cleared – Pending Rectification / Confirmation';

    let y = doc.lastAutoTable.finalY + 12;
    if (y > 220) { doc.addPage(); y = 20; }

    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    doc.text('Final QC Clearance & Sign-Off', 14, y);

    doc.autoTable({
      startY: y + 4,
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 3 },
      body: [
        ['Total Points / OK / NOK / NA', `${stats.totalPoints} / ${stats.ok} / ${stats.nok} / ${stats.na}`],
        ['Inspection Status', inspectionStatus],
        ['Handover Clearance Status', handoverStatus],
        ['Unresolved Snags', String(unresolvedSnags)],
        ['Inspector Name & Sign-Off', `${inspector} (${state.clearance.inspectorSign || 'Pending Signature'})`],
        ['Customer Acknowledgement', state.clearance.customerSign || 'Pending Acknowledgement'],
        ['Date', date]
      ]
    });

    // Add headers & page numbers across all pages
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(`NxtGen Build · VERTEX 33 WEST · ${tower} / ${flat}`, 14, 290);
      doc.text(`Page ${i} of ${pageCount}`, 196, 290, { align: 'right' });
    }

    return { doc, filename: `NxtGen_PDI_${tower.replace(/\s+/g, '')}_${flat}_${date}.pdf` };
  }

  window.PDFReport = { buildPdfDoc };
})();
