import { ChangeDetectionStrategy, Component, EventEmitter, OnInit, Output, inject, signal } from '@angular/core';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../../../shared/components/button/button.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { PublicNewsService } from '../../services/public-news.service';
import type { PublicNewsItem } from '../../services/public-news.util';

interface PressRelease {
  date: string;
  type: string;
  typeColor: string;
  typeBg: string;
  text: string;
  lang: 'hi' | 'en';
}

@Component({
  selector: 'app-press-releases-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalComponent, ButtonComponent, IconComponent],
  template: `
    <app-modal
      title="Press Releases & Official Statements"
      subtitle="Rajasthan Skill and Livelihoods Development Corporation (RSLDC)"
      size="lg"
      [scrollBody]="true"
      (close)="close.emit()"
    >
        <!-- Latest notices from the portal (GET /api/news): published EOI result orders with their PDFs -->
        @if (news.items().length) {
          <div class="space-y-6 mb-6">
            @for (n of news.items(); track n.id) {
              <div>
                <div class="flex items-center gap-3 mb-3 flex-wrap">
                  <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-navy-dark text-white">{{ n.date }}</span>
                  <span
                    class="inline-flex items-center px-2.5 py-0.5 rounded text-[11px] font-bold border"
                    [class]="n.isResultOrder ? 'text-[#B01A59] border-[#D6246E]/30 bg-[#FDEEF4]' : 'text-[#0B2A6B] border-[#0B2A6B]/30 bg-[#EEF1FA]'"
                  >
                    {{ n.isResultOrder ? 'EOI Result Order' : 'Notice' }}
                  </span>
                </div>
                <p class="m-0 text-sm text-slate-800 leading-relaxed font-semibold" [attr.lang]="n.lang">{{ n.title }}</p>
                @if (n.content) {
                  <p class="m-0 mt-1 text-xs text-slate-600 leading-relaxed">{{ n.content }}</p>
                }
                @if (n.attachmentPath) {
                  <button appButton variant="outline" size="sm" type="button" class="mt-3" (click)="openPdf(n)">
                    <app-icon name="eye" size="sm" />
                    <span>View PDF</span>
                  </button>
                }
                @if (pdfError() === n.id) {
                  <p class="m-0 mt-2 form-error-text">The PDF could not be opened. Please try again.</p>
                }
                <div class="h-px bg-slate-200 w-full mt-6"></div>
              </div>
            }
          </div>
        }

        <div class="space-y-6">
          @for (item of releases; track item.date + item.type; let last = $last) {
            <div class="group">
              <div class="flex items-center gap-3 mb-3">
                <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-navy-dark text-white">
                  {{ item.date }}
                </span>
                <span [class]="'inline-flex items-center px-2.5 py-0.5 rounded text-[11px] font-bold border ' + item.typeColor + ' ' + item.typeBg">
                  {{ item.type }}
                </span>
                <span class="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border border-slate-300 bg-slate-100 text-slate-700 uppercase">
                  {{ item.lang === 'hi' ? 'Hindi' : 'English' }}
                </span>
              </div>
              <p class="text-sm text-slate-800 leading-relaxed font-medium" [attr.lang]="item.lang">
                {{ item.text }}
              </p>
              @if (!last) {
                <div class="h-px bg-slate-200 w-full mt-6"></div>
              }
            </div>
          }

        </div>

        <ng-container modalFooter>
          <span class="text-xs text-slate-500 font-medium mr-auto">Source: RSLDC Public Relations & Media</span>
        </ng-container>
    </app-modal>
  `
})
export class PressReleasesModalComponent implements OnInit {
  @Output() close = new EventEmitter<void>();

  protected readonly news = inject(PublicNewsService);
  protected readonly pdfError = signal('');

  ngOnInit(): void {
    // Fresh list (new PDF links, latest published orders) each time the dialog opens.
    this.news.load(true);
  }

  protected openPdf(item: PublicNewsItem): void {
    this.pdfError.set('');
    this.news.openAttachment(item, () => this.pdfError.set(item.id));
  }

  releases: PressRelease[] = [
    {
      date: '28 Aug, 2026',
      type: 'Notification',
      typeColor: 'text-[#0B2A6B] border-[#0B2A6B]/30',
      typeBg: 'bg-[#FDEEF4]',
      text: 'Expression of Interest (EOI) invited for Empanelment of Training Partners under Mukhya Mantri Kaushal Vikas Yojana (MMKVY) for FY 2026-27 across key economic sectors in Rajasthan.',
      lang: 'en'
    },
    {
      date: '17 Aug, 2026',
      type: 'Meeting',
      typeColor: 'text-orange-600 border-orange-600/30',
      typeBg: 'bg-orange-50',
      text: 'राज्य कौशल एवं उद्यमिता समिति की प्रथम बैठक आयोजित - युवाओं को उद्योग की मांग के अनुरूप आधुनिक प्रशिक्षण देने एवं कौशल विकास योजनाओं में तेजी लाने पर विस्तृत चर्चा',
      lang: 'hi'
    },
    {
      date: '15 Jul, 2026',
      type: 'Event',
      typeColor: 'text-orange-600 border-orange-600/30',
      typeBg: 'bg-orange-50',
      text: 'विश्व युवा कौशल दिवस पर राज्य स्तरीय कार्यक्रम आयोजित, कौशल विकास के क्षेत्र में उत्कृष्ट प्रतिभाओं का हुआ सम्मान',
      lang: 'hi'
    },
    {
      date: '12 Jun, 2026',
      type: 'Partnership',
      typeColor: 'text-[#0B2A6B] border-[#0B2A6B]/30',
      typeBg: 'bg-[#FDEEF4]',
      text: 'RSLDC signs MoU with Sector Skill Councils to enhance industry-aligned certified skill training and placement linkages for youth across Rajasthan.',
      lang: 'en'
    },
    {
      date: '05 Jun, 2026',
      type: 'Statement',
      typeColor: 'text-orange-600 border-orange-600/30',
      typeBg: 'bg-orange-50',
      text: 'बोर्ड का उद्देश्य कौशल विकास के माध्यम से युवाओं को आत्मनिर्भर बनाना तथा उनके लिए बेहतर रोजगार के अवसर सुनिश्चित करना है - अध्यक्ष, श्री विश्वकर्मा कौशल विकास बोर्ड',
      lang: 'hi'
    },
    {
      date: '04 May, 2026',
      type: 'Review',
      typeColor: 'text-[#0B2A6B] border-[#0B2A6B]/30',
      typeBg: 'bg-[#FDEEF4]',
      text: 'State Level Skill Development Review Committee approves new batch allocations and biometric attendance device integration for FY 2026-27.',
      lang: 'en'
    },
    {
      date: '23 Apr, 2026',
      type: 'Skill Initiative',
      typeColor: 'text-orange-600 border-orange-600/30',
      typeBg: 'bg-orange-50',
      text: 'राज्य की 2 हजार युवतियों को डिजिटल सशक्त बनाने के लिए यूनिसेफ एफडीसीआर के माध्यम से करेगा प्रशिक्षित',
      lang: 'hi'
    },
    {
      date: '07 Apr, 2026',
      type: 'Rozgar Mela',
      typeColor: 'text-orange-600 border-orange-600/30',
      typeBg: 'bg-orange-50',
      text: 'युवा संबल मेला 2026 का किया आयोजन - 42 आशार्थियों को मेला स्थल पर ही ऑफर लेटर वितरित',
      lang: 'hi'
    }
  ];
}
