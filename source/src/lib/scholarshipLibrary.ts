// Built-in scholarship library — researched 26 Nov 2026 from official pages and reputable guides.
// Rules change every year: each entry links to its official page; always confirm before applying.

export type Track = 'MBA' | 'MiM' | 'MS backup' | 'Art' | 'Any master' ;
export type FundingKind = 'Full' | 'Partial' | 'Interest-free loan' | 'Loan scholarship' | 'Half grant / half loan' | 'Tuition award' | 'Monthly stipend';

export interface LibraryScholarship {
  key: string;
  name: string;
  provider: string;
  destination: string;
  tracks: Track[];
  funding: FundingKind;
  amount: string;
  covers: string[];
  awards: string;
  eligibility: string[];
  notEligible?: string[];
  workExperience: string;
  ageLimit: string;
  tests: string[];
  documents: string[];
  selection: string[];
  timeline: { opens?: string; deadline: string; interview?: string; results?: string };
  deadlineMonth: number; // 1-12, typical month the application closes (for planning)
  conditions: string[];
  applyVia: string;
  url: string;
  whenRishita: string; // when it fits her plan (BTech 2029 → deferred MBA / MiM / MS backup)
  verdict: 'Top pick' | 'Good fit' | 'Later (needs work experience)' | 'Backup path' | 'Art path' | 'Not eligible for MBA/MS-AI';
  source: string;
}

export const LIBRARY_VERSION = 1;
export const LIBRARY_CHECKED = '2026-11-26';

export const SCHOLARSHIP_LIBRARY: LibraryScholarship[] = [
  {
    key: 'stanford-reliance', name: 'Stanford Reliance Dhirubhai Fellowship', provider: 'Reliance Industries + Stanford GSB', destination: 'USA — Stanford GSB MBA',
    tracks: ['MBA'], funding: 'Full', amount: 'Full tuition support for the two-year Stanford MBA (Stanford estimated about US$145,000 when announced)',
    covers: ['MBA tuition and associated fees for 2 years'], awards: 'Up to 5 Indian fellows a year',
    eligibility: ['Indian citizen living in India', 'Admitted to the Stanford MBA on merit', 'Demonstrated financial need', 'Committed to contributing to India\'s development'],
    workExperience: 'As for the Stanford MBA (deferred enrollment possible as a student)', ageLimit: 'None stated',
    tests: ['GMAT or GRE (for the MBA application)', 'English test if required by Stanford'],
    documents: ['Fellowship application form', 'Full Stanford MBA application (essays, CV, 2 recommendations, transcripts)', 'Financial-need information'],
    selection: ['Stage 1: fellowship application (historically opens spring, closes early summer)', 'Finalists chosen', 'Stage 2: Stanford MBA application and admission decision', 'Fellowship awarded to admitted finalists with need'],
    timeline: { opens: 'Spring (check GSB page)', deadline: 'Historically late May – June for stage 1', results: 'With the MBA decision' }, deadlineMonth: 6,
    conditions: ['Must return to India within 2 years of the MBA and work for an Indian organisation for at least 2 years'],
    applyVia: 'Stanford GSB fellowship page, then the MBA application', url: 'https://www.gsb.stanford.edu/programs/mba/tuition-financial-aid',
    whenRishita: 'Apply alongside Stanford deferred enrollment (spring 2029) or her later MBA round', verdict: 'Top pick',
    source: 'Stanford GSB news releases (2008, 2013, 2014)',
  },
  {
    key: 'knight-hennessy', name: 'Knight-Hennessy Scholars', provider: 'Stanford University', destination: 'USA — any Stanford graduate programme incl. MBA',
    tracks: ['MBA', 'MS backup'], funding: 'Full', amount: 'Full funding for up to 3 years of graduate study at Stanford',
    covers: ['Tuition and fees', 'Stipend for housing, health insurance, books, living costs', 'Travel to/from Stanford', 'King Global Leadership Program'],
    awards: 'Up to about 100 scholars a year worldwide',
    eligibility: ['Any nationality, any field, no age limit', 'Must apply to, be admitted to and enrol in a full-time Stanford graduate degree', 'MBA applicants must submit their MBA application in Round 1'],
    notEligible: ['Knight-Hennessy does NOT defer scholar offers — a deferred-MBA admit must reapply for the year she will actually enrol'],
    workExperience: 'None required by KHS', ageLimit: 'None', tests: ['GMAT/GRE for the MBA; GRE if the MS programme asks', 'English test if Stanford requires it'],
    documents: ['KHS application: essays, CV, transcripts, 2 recommendations, short video', 'Separate Stanford degree-programme application'],
    selection: ['Application review', 'Finalists announced around January', 'Immersion Weekend at Stanford (February)', 'Scholars announced'],
    timeline: { opens: 'June', deadline: 'Early October (6 Oct 2026 for the 2027–28 cohort, 1 pm Pacific)', interview: 'Immersion Weekend, Feb', results: 'Feb–Mar' }, deadlineMonth: 10,
    conditions: ['Enrol the year selected (no deferral)', 'Take part in the leadership programme'],
    applyVia: 'knight-hennessy.stanford.edu + Stanford degree application', url: 'https://knight-hennessy.stanford.edu/admission/before-you-apply/eligibility',
    whenRishita: 'For the year she actually starts the Stanford MBA (≈2031–33); also possible for a Stanford MS in Oct 2028', verdict: 'Top pick',
    source: 'knight-hennessy.stanford.edu eligibility and deadlines pages',
  },
  {
    key: 'hbs-need', name: 'Harvard Business School need-based fellowships', provider: 'Harvard Business School', destination: 'USA — HBS MBA',
    tracks: ['MBA'], funding: 'Partial', amount: 'Average about US$100,000 over two years (about $50,000 a year); about 10% of students get full tuition',
    covers: ['Tuition and fees (living costs paid by the student)'], awards: 'About half of the MBA class',
    eligibility: ['Admitted HBS MBA students, domestic and international', 'Need assessed from pre-MBA income, assets, background and undergraduate debt'],
    workExperience: 'As for HBS (2+2 deferral available)', ageLimit: 'None', tests: ['GMAT or GRE', 'English test if required'],
    documents: ['HBS financial aid application after admission', 'Income and asset documents (family and own)'],
    selection: ['Admission first', 'Financial aid application', 'Need-based award offered'],
    timeline: { deadline: 'After admission, per the HBS financial aid calendar' }, deadlineMonth: 5,
    conditions: ['Need re-assessed each year', 'Gift aid, not repaid'],
    applyVia: 'HBS financial aid portal after admission', url: 'https://www.hbs.edu/mba/financial-aid/fast-facts',
    whenRishita: 'After an HBS admit (2+2 in spring 2029, or a later round)', verdict: 'Good fit', source: 'hbs.edu Fast Facts',
  },
  {
    key: 'forte', name: 'Forté Fellowship', provider: 'Forté Foundation partner business schools', destination: 'USA, UK, Europe, Canada — partner MBA schools',
    tracks: ['MBA', 'MiM'], funding: 'Partial', amount: 'Set by each school — e.g. Oxford Saïd up to £30,000; INSEAD €10,000–15,000',
    covers: ['Tuition scholarship', 'Forté conference, leadership programmes, network'], awards: 'Thousands of fellows to date; a few per school per intake',
    eligibility: ['Admitted to a Forté partner school', 'Leadership record and commitment to advancing women in business'],
    workExperience: 'As for the school', ageLimit: 'None', tests: ['GMAT/GRE for the school'],
    documents: ['Usually no separate application — chosen from the MBA application (some schools add an essay, e.g. INSEAD)'],
    selection: ['School selects from admitted candidates, often in Rounds 1–2'],
    timeline: { deadline: 'Apply to the MBA in Round 1 or 2 for the best chance' }, deadlineMonth: 9,
    conditions: ['Fellow-ambassador duties at some schools'],
    applyVia: 'Through the MBA application', url: 'https://www.fortefoundation.org/fellows',
    whenRishita: 'Every MBA she applies to — target Round 1/2. Also join Forté MBALaunch / College-to-business programmes while a student', verdict: 'Top pick',
    source: 'Forté Foundation; Oxford Saïd and INSEAD Forté pages',
  },
  {
    key: 'chevening', name: 'Chevening Scholarship (India)', provider: 'UK Government (FCDO)', destination: 'UK — any one-year master\'s incl. MBA',
    tracks: ['MBA', 'MS backup', 'Any master'], funding: 'Full', amount: 'Tuition (MBA tuition capped at about £22,000), monthly stipend, flights, visa and arrival allowances',
    covers: ['Tuition (cap for MBA)', 'Living stipend', 'Return flights', 'Visa and health surcharge', 'Arrival and departure allowances'], awards: 'Dozens of Indian scholars each year',
    eligibility: ['Indian citizen', 'UK 2:1-equivalent undergraduate degree', 'At least 2,800 hours (about 2 years) of work after the undergraduate degree', 'Three eligible UK master\'s course choices', 'Unconditional offer from one course by early July'],
    notEligible: ['Work done as a compulsory part of the degree does not count'],
    workExperience: '2,800 hours after graduation (full-time, part-time, voluntary and internships count)', ageLimit: 'None',
    tests: ['English test for the university', 'GMAT/GRE if the UK MBA asks'],
    documents: ['Online application with 4 essays (leadership, networking, studying in the UK, career plan)', '2 references', 'Transcripts and degree certificate', 'Passport', 'Three course choices'],
    selection: ['Eligibility screening (Oct)', 'Independent assessment', 'Interview shortlist (Feb)', 'Interviews (Mar–Apr)', 'Results from mid-June', 'Unconditional offer by early July'],
    timeline: { opens: 'Early August', deadline: 'Early October (6 Oct 2026 for 2027–28)', interview: 'Mar–Apr', results: 'From mid-June' }, deadlineMonth: 10,
    conditions: ['Return to India for at least 2 years after the course', 'No AI-generated answers — applications are checked'],
    applyVia: 'chevening.org', url: 'https://www.chevening.org/scholarship/india/',
    whenRishita: 'Earliest Aug–Oct 2031 (after 2 years of work), for a UK one-year MBA or master\'s', verdict: 'Later (needs work experience)',
    source: 'gov.uk announcement; Chevening 2027–28 guides',
  },
  {
    key: 'fulbright-nehru', name: 'Fulbright-Nehru Master\'s Fellowships', provider: 'USIEF (US–India Educational Foundation)', destination: 'USA — master\'s degree',
    tracks: ['Any master'], funding: 'Full', amount: 'Tuition and fees, living costs, round-trip airfare, J-1 visa support, health cover — up to 2 years',
    covers: ['Tuition and fees', 'Living stipend', 'Airfare', 'J-1 visa support', 'Health insurance'], awards: 'Limited number each year',
    eligibility: ['Indian citizen with a US-bachelor\'s-equivalent degree', 'At least 3 years of full-time paid professional experience', 'Field must be on the year\'s restricted list (e.g. public health, urban planning, economics)', 'Commit to return to India'],
    notEligible: ['MBA and general business are usually not on the eligible list — check the year\'s field list', 'No support for dependants', 'Government employees not eligible'],
    workExperience: '3 years full-time paid', ageLimit: 'None stated',
    tests: ['GRE/GMAT as required by US universities', 'TOEFL/IELTS'],
    documents: ['CV', 'Degree certificates and mark sheets', 'Proof of work experience', '3 reference letters', 'Personal statement / essays'],
    selection: ['Online application', 'Shortlist', 'Interview in India', 'University placement by USIEF/IIE'],
    timeline: { deadline: 'Mid-May to 1 July, a year before study' }, deadlineMonth: 6,
    conditions: ['Return to India after the fellowship (J-1 home-residency rule)'],
    applyVia: 'usief.org.in', url: 'https://www.usief.org.in/',
    whenRishita: 'Only if she later chooses an eligible field (not a standard MBA) after 3 years of work', verdict: 'Later (needs work experience)',
    source: 'usief.org.in; 2027–28 guides',
  },
  {
    key: 'rhodes-india', name: 'Rhodes Scholarship for India', provider: 'Rhodes Trust', destination: 'UK — University of Oxford (postgraduate)',
    tracks: ['MS backup', 'Any master'], funding: 'Full', amount: 'All Oxford course fees plus a living stipend (about £19,800 a year quoted), flights and visa',
    covers: ['University and college fees', 'Annual stipend', 'Flights', 'Visa and health surcharge'], awards: 'About 5 scholars from India a year',
    eligibility: ['Indian citizen', 'Age limit set each cycle (about 18–23 on 1 October of the application year; older limit in some cases)', 'Outstanding academic record (first class)', 'Leadership, character and commitment to others'],
    notEligible: ['Oxford MBA needs about 2 years of full-time work — not possible straight after BTech'],
    workExperience: 'None for most master\'s; MBA needs work experience', ageLimit: 'About 18–23 (check yearly)',
    tests: ['English test if Oxford requires it', 'GRE only if the Oxford course asks'],
    documents: ['Online application', 'Personal statement', 'Academic statement', 'CV', 'Transcripts', '5–6 references (academic and character)'],
    selection: ['Shortlist', 'Interviews (Sep–Nov)', 'Final selection', 'Oxford admission required separately'],
    timeline: { opens: '1 June', deadline: '23 July (India constituency)', interview: 'Autumn', results: 'Late autumn' }, deadlineMonth: 7,
    conditions: ['Must also win admission to the Oxford course'],
    applyVia: 'rhodeshouse.ox.ac.uk', url: 'https://www.rhodeshouse.ox.ac.uk/scholarships/apply/india',
    whenRishita: 'Apply 1 Jun – 23 Jul 2028 (final BTech year) for an Oxford MSc (e.g. AI, management science) starting Oct 2029', verdict: 'Backup path',
    source: 'Rhodes House India information for candidates',
  },
  {
    key: 'eiffel', name: 'France Excellence Eiffel Scholarship', provider: 'French Ministry for Europe and Foreign Affairs (Campus France)', destination: 'France — master\'s incl. economics & management',
    tracks: ['MiM', 'MS backup'], funding: 'Monthly stipend', amount: 'About €1,200 a month for master\'s; tuition NOT covered',
    covers: ['Monthly allowance', 'Return travel', 'Health insurance', 'Help with housing and cultural activities'], awards: 'About 400 master\'s awards a year worldwide',
    eligibility: ['Non-French national', 'Nominated by a French institution (HEC, ESSEC, ESCP, universities)', 'Field: economics & management, sciences, engineering, law, etc.', 'Age limit (about 29 at selection — check yearly)'],
    workExperience: 'Not required', ageLimit: 'About 29 or under',
    tests: ['GMAT/GRE if the school requires it', 'English (or French) test'],
    documents: ['Application to the French school', 'CV, transcripts, motivation letter', 'School nominates her to Campus France'],
    selection: ['Apply to the French master\'s', 'School\'s internal Eiffel deadline (Oct–Nov)', 'School submits nominations (early January)', 'Results around April'],
    timeline: { opens: 'October', deadline: 'School deadline Oct–Nov; Campus France deadline early January', results: 'Around mid-April' }, deadlineMonth: 11,
    conditions: ['Tuition still payable (combine with school merit awards)'],
    applyVia: 'Through the French institution', url: 'https://www.campusfrance.org/en/france-excellence-eiffel-scholarship-program',
    whenRishita: 'Oct–Nov 2028 with MiM applications to HEC / ESSEC / ESCP (start Sep 2029)', verdict: 'Good fit',
    source: 'Campus France and university Eiffel pages',
  },
  {
    key: 'great-india', name: 'GREAT Scholarships (India)', provider: 'British Council + UK universities', destination: 'UK — one-year taught master\'s at participating universities',
    tracks: ['MiM', 'MBA', 'MS backup', 'Art'], funding: 'Tuition award', amount: 'At least £10,000 off tuition (up to about £13,000 at some universities)',
    covers: ['Tuition fees only'], awards: 'About 12–26 awards for India across 13–26 universities (varies yearly)',
    eligibility: ['Indian citizen', 'Offer for a one-year full-time taught master\'s at a participating university', 'Course must be on that university\'s GREAT list (some include MBA, management, creative arts)'],
    workExperience: 'Depends on the course', ageLimit: 'None',
    tests: ['English test for the university'],
    documents: ['University application', 'University\'s GREAT scholarship form / essay'],
    selection: ['Apply to the course', 'Apply to the university\'s GREAT scholarship', 'University selects'],
    timeline: { opens: 'List published around December', deadline: 'April–May (each university sets its own)' }, deadlineMonth: 5,
    conditions: ['Act as a GREAT ambassador during the year'],
    applyVia: 'Participating university', url: 'https://study-uk.britishcouncil.org/scholarships-funding/great-scholarships/india',
    whenRishita: 'Apr–May 2029 for a UK one-year MiM/MSc starting Sep 2029 (and art master\'s options)', verdict: 'Good fit',
    source: 'British Council Study UK; university GREAT pages',
  },
  {
    key: 'erasmus-mundus', name: 'Erasmus Mundus Joint Master scholarships', provider: 'European Union', destination: 'Europe — 2+ countries per programme',
    tracks: ['MS backup', 'MiM', 'Any master'], funding: 'Full', amount: 'Full tuition plus a monthly allowance of about €1,000–1,500, travel and insurance',
    covers: ['Tuition', 'Monthly allowance', 'Travel and installation costs', 'Insurance'], awards: '75 Indian students won for 2026–28',
    eligibility: ['Bachelor\'s degree (final-year students can usually apply)', 'English proficiency', 'Programme-specific requirements (AI, data science, management tracks exist)'],
    workExperience: 'Usually not required', ageLimit: 'None',
    tests: ['IELTS/TOEFL', 'GRE only for some programmes'],
    documents: ['Programme application (each consortium has its own portal)', 'CV, transcripts, motivation letter, 2 recommendations'],
    selection: ['Consortium reviews', 'Some interviews', 'Ranked scholarship list'],
    timeline: { opens: 'October–November', deadline: 'December–March (each programme differs)', results: 'March–May' }, deadlineMonth: 1,
    conditions: ['Study in at least two countries', 'Full-time attendance'],
    applyVia: 'Each Erasmus Mundus programme website', url: 'https://erasmus-plus.ec.europa.eu/programme-guide/part-b/key-action-2/erasmus-mundus',
    whenRishita: 'Dec 2028 – Mar 2029 for the MS AI/ML backup (or a management joint master)', verdict: 'Backup path',
    source: 'EU Delegation to India (June 2026); Erasmus+ guide',
  },
  {
    key: 'daad', name: 'DAAD scholarships (Germany)', provider: 'German Academic Exchange Service', destination: 'Germany — master\'s; separate line for Fine Art / Design',
    tracks: ['MS backup', 'Art'], funding: 'Monthly stipend', amount: 'About €992 a month plus insurance and travel allowance (German public universities charge little or no tuition)',
    covers: ['Monthly stipend', 'Health insurance', 'Travel allowance', 'Sometimes a German course'], awards: 'Varies by programme',
    eligibility: ['Strong academic record', 'Programme-specific: the "all disciplines" master\'s scholarship may not list India in 2027–28; EPOS courses need about 2 years\' relevant work; Fine Art/Design scholarship is open to artists'],
    workExperience: 'EPOS: about 2 years; others: none', ageLimit: 'Degree usually not older than about 6 years',
    tests: ['IELTS/TOEFL (or German)', 'Portfolio for the arts scholarship'],
    documents: ['DAAD portal application', 'CV, motivation letter, transcripts', 'Recommendation(s)', 'Art portfolio (arts line)'],
    selection: ['DAAD review', 'Possible interview'], timeline: { deadline: 'About mid-October a year before study (arts: Oct–Nov)' }, deadlineMonth: 10,
    conditions: ['Full-time study in Germany'],
    applyVia: 'DAAD scholarship database', url: 'https://www.daad.in/en/',
    whenRishita: 'Oct 2028 for a German MS backup; the Fine Art/Design line is an option if she ever does an art master\'s', verdict: 'Backup path',
    source: 'DAAD India; 2027–28 guides (India eligibility varies — verify in the database)',
  },
  {
    key: 'aga-khan', name: 'Aga Khan Foundation International Scholarship Programme', provider: 'Aga Khan Foundation', destination: 'Any country except the UK',
    tracks: ['Any master', 'MBA', 'MS backup'], funding: 'Half grant / half loan', amount: 'Tuition and living expenses, 50% grant and 50% loan',
    covers: ['Tuition', 'Living costs'], awards: 'Limited, competitive',
    eligibility: ['National of a selected developing country (India included)', 'Excellent academic record', 'No other means of financing', 'Usually under about 30'],
    notEligible: ['Study in the United Kingdom is not covered'],
    workExperience: 'Not required', ageLimit: 'About under 30',
    tests: ['As required by the university'],
    documents: ['AKF application via the India office', 'Admission proof', 'Financial documents', 'References'],
    selection: ['Application to the local AKF office', 'Interview', 'Award in June–July'],
    timeline: { opens: 'January', deadline: '31 March', results: 'June–July' }, deadlineMonth: 3,
    conditions: ['Repay 50% over about 5 years starting 6 months after study'],
    applyVia: 'Aga Khan Foundation (India), New Delhi', url: 'https://the.akdn/en/international-scholarships',
    whenRishita: 'Jan–Mar of the year she starts (2029 for MiM/MS, or the MBA year)', verdict: 'Good fit', source: 'AKDN scholarship page',
  },
  {
    key: 'jn-tata', name: 'J N Tata Endowment Loan Scholarship', provider: 'J N Tata Endowment (Tata Trusts)', destination: 'Any country — postgraduate study abroad',
    tracks: ['MBA', 'MiM', 'MS backup', 'Any master'], funding: 'Loan scholarship', amount: 'About ₹1–10 lakh (some recent cycles quote up to ₹20 lakh); plus possible travel grant',
    covers: ['Part of tuition and living costs'], awards: 'Several hundred a year',
    eligibility: ['Indian national', 'Graduate with a strong academic record', 'Admission or application to a recognised postgraduate programme abroad'],
    workExperience: 'Not required', ageLimit: 'Generally under 45',
    tests: ['JN Tata aptitude test (online)', 'Interview'],
    documents: ['Online application', 'Transcripts and degree', 'Admission/application proof', 'Test scores (GMAT/GRE/IELTS)', 'Financial information'],
    selection: ['Online application (Jan–Mar)', 'Aptitude test (late April / early May)', 'Interview (May–June)', 'Results mid-July'],
    timeline: { opens: 'Early January', deadline: 'Late March', interview: 'May–June', results: 'Mid-July' }, deadlineMonth: 3,
    conditions: ['Repayable loan scholarship — repayment in instalments after the course'],
    applyVia: 'jntataendowment.org', url: 'https://jntataendowment.org/',
    whenRishita: 'Jan–Mar 2029 (if going abroad in 2029) or the year of the MBA', verdict: 'Good fit', source: 'JN Tata Endowment; 2026 cycle guides',
  },
  {
    key: 'kc-mahindra', name: 'K C Mahindra Scholarship for Postgraduate Studies Abroad', provider: 'K C Mahindra Education Trust', destination: 'Any country — postgraduate study',
    tracks: ['MBA', 'MiM', 'MS backup', 'Any master'], funding: 'Interest-free loan', amount: 'Up to ₹10 lakh for the top 3 fellows; about ₹5 lakh for others',
    covers: ['Tuition, living, travel'], awards: 'At least about 50 a year',
    eligibility: ['Indian citizen', 'First-class degree (or equivalent)', 'Admission or application to a postgraduate course abroad (final-year students may apply)'],
    notEligible: ['Undergraduate study, seminars or conferences abroad'],
    workExperience: 'Not required', ageLimit: 'None stated',
    tests: ['Interview if shortlisted'], documents: ['Online form', 'Transcripts', 'Admission/application proof', 'ID documents'],
    selection: ['Document shortlist', 'Interview (around June)'],
    timeline: { deadline: 'March–April' , interview: 'June' }, deadlineMonth: 4,
    conditions: ['Repay the interest-free loan after the course'],
    applyVia: 'kcmet.org', url: 'https://www.kcmet.org/What-we-do-Scholarship-Grants.aspx',
    whenRishita: 'Mar–Apr 2029 or the MBA year', verdict: 'Good fit', source: 'KCMET FAQs 2026',
  },
  {
    key: 'narotam-sekhsaria', name: 'Narotam Sekhsaria Foundation PG Scholarship', provider: 'Narotam Sekhsaria Foundation', destination: 'India or abroad — top institutions',
    tracks: ['MBA', 'MiM', 'MS backup', 'Any master'], funding: 'Interest-free loan', amount: 'Up to about ₹20 lakh, based on course and need',
    covers: ['Tuition (repayable)', 'Mentorship'], awards: 'Selective',
    eligibility: ['Indian national living in India', 'Consistently high academic record', 'Admission to a prestigious postgraduate programme for the Fall intake'],
    workExperience: 'Not required', ageLimit: 'None stated (check yearly)',
    tests: ['Rigorous assessment and interview'], documents: ['Online application', 'Academic records', 'Admission proof', 'Essays/SOP', 'Financial details'],
    selection: ['Application', 'Assessment', 'Interview'], timeline: { deadline: 'Mid-to-late March' }, deadlineMonth: 3,
    conditions: ['Repayable without interest'],
    applyVia: 'pg.nsfoundation.co.in', url: 'https://pg.nsfoundation.co.in/',
    whenRishita: 'Mar 2029 (Fall 2029 start) or the MBA year', verdict: 'Good fit', source: 'NS Foundation; 2026 cycle guides',
  },
  {
    key: 'lady-meherbai', name: 'Lady Meherbai D Tata Education Trust Scholarship', provider: 'Tata Trusts', destination: 'USA, UK, Europe',
    tracks: ['Any master'], funding: 'Partial', amount: 'Gift of about ₹3–6 lakh towards tuition',
    covers: ['Part of tuition'], awards: 'Limited',
    eligibility: ['Indian woman graduate of a reputed university', 'Consistent strong academic record', 'Priority fields: social work, social sciences, education, public health, psychology, women\'s and children\'s welfare'],
    notEligible: ['MBA/AI are usually outside the priority fields — check the year\'s announcement'],
    workExperience: 'Check announcement', ageLimit: 'Check announcement',
    tests: ['As required by the university'], documents: ['Application form by email', 'Mandatory documents listed in the announcement'],
    selection: ['Trust review'], timeline: { deadline: 'Around March–May (moved earlier recently)' }, deadlineMonth: 3,
    conditions: ['Gift scholarship (not repaid)'],
    applyVia: 'Tata Trusts Individual Grants Programme', url: 'https://www.tatatrusts.org/our-work/individual-grants-programme/education-grants',
    whenRishita: 'Only if her course falls in a priority field', verdict: 'Not eligible for MBA/MS-AI', source: 'Tata Trusts 2026–27 announcement',
  },
  {
    key: 'inlaks', name: 'Inlaks Shivdasani Foundation Scholarship', provider: 'Inlaks Shivdasani Foundation', destination: 'Top universities in USA, UK, Europe',
    tracks: ['Art'], funding: 'Full', amount: 'Up to about US$120,000 total (tuition, living, one-way travel, visa, health)',
    covers: ['Tuition', 'Living', 'One-way travel', 'Visa', 'Health'], awards: 'Small number a year',
    eligibility: ['Indian passport holder resident in India', 'Age limit about 30 (born on/after 1 Jan of the cut-off year)', 'Offer from a top university', 'Fields such as fine arts, humanities, social sciences, pure sciences, law'],
    notEligible: ['Excludes MBA/management, business & finance, computer science and engineering'],
    workExperience: 'Not required', ageLimit: 'About 30',
    tests: ['As required by the university'], documents: ['Online application', 'Offer letter', 'Portfolio for art courses', 'References'],
    selection: ['Shortlist', 'Interview'], timeline: { opens: 'January–February', deadline: 'About 31 March' }, deadlineMonth: 3,
    conditions: [], applyVia: 'inlaksfoundation.org', url: 'https://inlaksfoundation.org/opportunities/scholarship',
    whenRishita: 'Not for MBA or MS AI — only relevant if she ever pursues a fine-art master\'s', verdict: 'Art path', source: 'Inlaks Foundation scholarship page',
  },
];

// ---- keep the built-in library mirrored as read-only global records (so tracking & sync work) ----
import { idbAll, idbBulk, idbGet, type StoreName } from './db';
import type { Scholarship } from './types';
export const libId = (key: string) => 'lib-' + key;
export async function syncScholarshipLibrary() {
  const flag = await idbGet<{ value: number }>('settings', 'scholarshipLibrary');
  if (flag?.value === LIBRARY_VERSION) return;
  const existing = new Set((await idbAll<Scholarship>('scholarships')).map((s) => s.id));
  const t = LIBRARY_CHECKED + 'T00:00:00.000Z';
  const ops: { store: StoreName; value: unknown }[] = SCHOLARSHIP_LIBRARY.map((e) => ({ store: 'scholarships' as StoreName, value: {
    id: libId(e.key), studentId: null, createdAt: t, updatedAt: t, createdByRole: 'admin', updatedByRole: 'admin', libraryKey: e.key,
    name: e.name, provider: e.provider, country: e.destination, funding: e.funding === 'Full' ? 'full' : 'partial', amount: e.amount,
    eligibility: e.eligibility.join(' • '), documents: e.documents.join(' • '), url: e.url,
  } satisfies Scholarship & { updatedByRole: string } }));
  ops.push({ store: 'settings', value: { id: 'scholarshipLibrary', studentId: null, value: LIBRARY_VERSION, createdAt: t, updatedAt: t } });
  void existing;
  await idbBulk(ops);
}
export const libraryEntry = (key?: string) => SCHOLARSHIP_LIBRARY.find((e) => e.key === key);
export function checklistItems(s: { libraryKey?: string; documents?: string }): string[] {
  const e = libraryEntry(s.libraryKey);
  if (e) return [...e.tests.map((x) => 'Test: ' + x), ...e.documents.map((x) => 'Document: ' + x), 'Submitted application'];
  return [...(s.documents || '').split(/[,•\n]/).map((x) => x.trim()).filter(Boolean).map((x) => 'Document: ' + x), 'Submitted application'];
}
