import { config, getCompanyProfile } from '../config';
import { CompanyEntity } from '../types';

class Mutex {
  private mutex = Promise.resolve();

  lock(): Promise<() => void> {
    let begin: (unlock: () => void) => void = () => {};
    this.mutex = this.mutex.then(() => {
      return new Promise(begin);
    });
    return new Promise((res) => {
      begin = res;
    });
  }
}

export class SequenceService {
  private static mutex = new Mutex();
  private static reservedEnquiry: Record<CompanyEntity, number | null> = {
    AMBICA_ENGINEERS: null,
    AMBICA_PANELS: null,
  };
  private static reservedQuotation: Record<CompanyEntity, number | null> = {
    AMBICA_ENGINEERS: null,
    AMBICA_PANELS: null,
  };
  private static reservedOrder: Record<CompanyEntity, number | null> = {
    AMBICA_ENGINEERS: null,
    AMBICA_PANELS: null,
  };
  private static reservedPI: Record<CompanyEntity, number | null> = {
    AMBICA_ENGINEERS: null,
    AMBICA_PANELS: null,
  };

  /**
   * Atomically allocates the next Enquiry number (e.g. ENR-002819 or ENR-AP-000101)
   */
  public static async getNextEnquiryNumber(currentMax: number, company: CompanyEntity = 'AMBICA_ENGINEERS'): Promise<string> {
    const unlock = await this.mutex.lock();
    try {
      const profile = getCompanyProfile(company);
      const resVal = this.reservedEnquiry[company];
      const base = resVal !== null ? Math.max(currentMax, resVal) : currentMax;
      const nextNum = base + 1;
      this.reservedEnquiry[company] = nextNum;
      return `${profile.prefixes.enquiry}${String(nextNum).padStart(6, '0')}`;
    } finally {
      unlock();
    }
  }

  /**
   * Atomically allocates the next Quotation number (e.g. AELPL/26-27/188 or APIPL/26-27/101)
   */
  public static async getNextQuotationNumber(currentMax: number, company: CompanyEntity = 'AMBICA_ENGINEERS'): Promise<string> {
    const unlock = await this.mutex.lock();
    try {
      const profile = getCompanyProfile(company);
      const resVal = this.reservedQuotation[company];
      const base = resVal !== null ? Math.max(currentMax, resVal) : currentMax;
      const nextNum = Math.max(base + 1, company === 'AMBICA_PANELS' ? 1 : 6);
      this.reservedQuotation[company] = nextNum;
      return `${profile.prefixes.quotation}${String(nextNum).padStart(3, '0')}`;
    } finally {
      unlock();
    }
  }

  /**
   * Atomically allocates the next Order number (e.g. AE/26-27/O180 or AP/26-27/O101)
   */
  public static async getNextOrderNumber(currentMax: number, company: CompanyEntity = 'AMBICA_ENGINEERS'): Promise<string> {
    const unlock = await this.mutex.lock();
    try {
      const profile = getCompanyProfile(company);
      const resVal = this.reservedOrder[company];
      const base = resVal !== null ? Math.max(currentMax, resVal) : currentMax;
      const nextNum = base + 1;
      this.reservedOrder[company] = nextNum;
      return `${profile.prefixes.order}${nextNum}`;
    } finally {
      unlock();
    }
  }

  /**
   * Atomically allocates the next PI number (e.g. AELPL/26-27/188 or APIPL/26-27/101)
   */
  public static async getNextPINumber(currentMax: number, company: CompanyEntity = 'AMBICA_ENGINEERS'): Promise<string> {
    const unlock = await this.mutex.lock();
    try {
      const profile = getCompanyProfile(company);
      const resVal = this.reservedPI[company];
      const base = resVal !== null ? Math.max(currentMax, resVal) : currentMax;
      const nextNum = Math.max(base + 1, company === 'AMBICA_PANELS' ? 1 : 6);
      this.reservedPI[company] = nextNum;
      return `${profile.prefixes.pi}${String(nextNum).padStart(3, '0')}`;
    } finally {
      unlock();
    }
  }

  public static syncSequence(type: 'enquiry' | 'quotation' | 'order' | 'pi', num: number, company: CompanyEntity = 'AMBICA_ENGINEERS') {
    if (type === 'enquiry') this.reservedEnquiry[company] = Math.max(this.reservedEnquiry[company] || 0, num);
    if (type === 'quotation') this.reservedQuotation[company] = Math.max(this.reservedQuotation[company] || 0, num);
    if (type === 'order') this.reservedOrder[company] = Math.max(this.reservedOrder[company] || 0, num);
    if (type === 'pi') this.reservedPI[company] = Math.max(this.reservedPI[company] || 0, num);
  }
}
