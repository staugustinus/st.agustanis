export interface BeirutBibleVerse {
  id: string;
  outcome: 'win' | 'loss';
  textAr: string;
  refAr: string;
  textEn: string;
  refEn: string;
}

/**
 * آيات من الكتاب المقدس — الطبعة البيروتية (ترجمة فانديك)
 */
export const BEIRUT_BIBLE_VERSES: BeirutBibleVerse[] = [
  // ==================== آيات عند الفوز ====================
  {
    id: 'win_1',
    outcome: 'win',
    textAr: '«أَسْتَطِيعُ كُلَّ شَيْءٍ فِي الْمَسِيحِ الَّذِي يُقَوِّينِي.»',
    refAr: 'فيلبي ٤: ١٣',
    textEn: '“I can do all things through Christ who strengthens me.”',
    refEn: 'Philippians 4:13',
  },
  {
    id: 'win_2',
    outcome: 'win',
    textAr: '«وَلَكِنْ شُكْراً لِلَّهِ الَّذِي يَقُودُنَا فِي مَوْكِبِ نُصْرَتِهِ فِي الْمَسِيحِ كُلَّ حِينٍ.»',
    refAr: '٢ كورنثوس ٢: ١٤',
    textEn: '“Now thanks be to God who always leads us in triumph in Christ.”',
    refEn: '2 Corinthians 2:14',
  },
  {
    id: 'win_3',
    outcome: 'win',
    textAr: '«اِفْرَحُوا فِي الرَّبِّ كُلَّ حِينٍ، وَأَقُولُ أَيْضاً: افْرَحُوا.»',
    refAr: 'فيلبي ٤: ٤',
    textEn: '“Rejoice in the Lord always. Again I will say, rejoice!”',
    refEn: 'Philippians 4:4',
  },
  {
    id: 'win_4',
    outcome: 'win',
    textAr: '«هَذَا هُوَ الْيَوْمُ الَّذِي صَنَعُهُ الرَّبُّ، نَبْتَهِجُ وَنَفْرَحُ فِيهِ.»',
    refAr: 'مزمور ١١٨: ٢٤',
    textEn: '“This is the day the Lord has made; we will rejoice and be glad in it.”',
    refEn: 'Psalm 118:24',
  },
  {
    id: 'win_5',
    outcome: 'win',
    textAr: '«عَظَّمَ الرَّبُّ الْعَمَلَ مَعَنَا فَصِرْنَا فَرِحِينَ.»',
    refAr: 'مزمور ١٢٦: ٣',
    textEn: '“The Lord has done great things for us, and we are glad.”',
    refEn: 'Psalm 126:3',
  },
  {
    id: 'win_6',
    outcome: 'win',
    textAr: '«نِعْمَةٌ لَكُمْ وَسَلاَمٌ مِنَ اللهِ أَبِينَا وَالرَّبِّ يَسُوعَ الْمَسِيحِ.»',
    refAr: 'رومية ١: ٧',
    textEn: '“Grace to you and peace from God our Father and the Lord Jesus Christ.”',
    refEn: 'Romans 1:7',
  },
  {
    id: 'win_7',
    outcome: 'win',
    textAr: '«وَلَكِنْ شُكْراً لِلَّهِ الَّذِي يُعْطِينَا الْغَلَبَةَ بِرَبِّنَا يَسُوعَ الْمَسِيحِ.»',
    refAr: '١ كورنثوس ١٥: ٥٧',
    textEn: '“But thanks be to God, who gives us the victory through our Lord Jesus Christ.”',
    refEn: '1 Corinthians 15:57',
  },
  {
    id: 'win_8',
    outcome: 'win',
    textAr: '«فَلْنَسْعَ بِصَبْرٍ فِي الْجِهَادِ الْمَوْضُوعِ أَمَامَنَا، نَاظِرِينَ إِلَى رَئِيسِ الإِيمَانِ وَمُكَمِّلِهِ يَسُوعَ.»',
    refAr: 'عبرانيين ١٢: ١-٢',
    textEn: '“Let us run with endurance the race that is set before us, looking unto Jesus.”',
    refEn: 'Hebrews 12:1-2',
  },
  {
    id: 'win_9',
    outcome: 'win',
    textAr: '«الْمَجْدُ لِلَّهِ فِي الأَعَالِي، وَعَلَى الأَرْضِ السَّلاَمُ، وَبِالنَّاسِ الْمَسَرَّةُ.»',
    refAr: 'لوقا ٢: ١٤',
    textEn: '“Glory to God in the highest, and on earth peace, goodwill toward men!”',
    refEn: 'Luke 2:14',
  },
  {
    id: 'win_10',
    outcome: 'win',
    textAr: '«نِعِمَّا أَيُّهَا الْعَبْدُ الصَّالِحُ وَالأَمِينُ! كُنْتَ أَمِيناً فِي الْقَلِيلِ فَأُقِيمُكَ عَلَى الْكَثِيرِ.»',
    refAr: 'متى ٢٥: ٢١',
    textEn: '“Well done, good and faithful servant; you were faithful over a few things, I will make you ruler over many.”',
    refEn: 'Matthew 25:21',
  },
  {
    id: 'win_11',
    outcome: 'win',
    textAr: '«الرَّبُّ نُورِي وَخَلاَصِي، مِمَّنْ أَخَافُ؟ الرَّبُّ حِصْنُ حَيَاتِي، مِمَّنْ أَرْتَعِبُ؟»',
    refAr: 'مزمور ٢٧: ١',
    textEn: '“The Lord is my light and my salvation; whom shall I fear?”',
    refEn: 'Psalm 27:1',
  },
  {
    id: 'win_12',
    outcome: 'win',
    textAr: '«كُلُّ عَطِيَّةٍ صَالِحَةٍ وَكُلُّ مَوْهِبَةٍ تَامَّةٍ هِيَ مِنْ فَوْقُ، نَازِلَةٌ مِنْ عِنْدِ أَبِي الأَنْوَارِ.»',
    refAr: 'يعقوب ١: ١٧',
    textEn: '“Every good gift and every perfect gift is from above, and comes down from the Father of lights.”',
    refEn: 'James 1:17',
  },

  // ==================== آيات عند الخسارة (تشجيع ورجاء) ====================
  {
    id: 'loss_1',
    outcome: 'loss',
    textAr: '«لاَ تَخَفْ لأَنِّي مَعَكَ. لاَ تَتَلَفَّتْ لأَنِّي إِلَهُكَ. قَدْ أَيَّدْتُكَ وَأَعَنْتُكَ.»',
    refAr: 'إشعياء ٤١: ١٠',
    textEn: '“Fear not, for I am with you; be not dismayed, for I am your God. I will strengthen you.”',
    refEn: 'Isaiah 41:10',
  },
  {
    id: 'loss_2',
    outcome: 'loss',
    textAr: '«لأَنَّ الصِّدِّيقَ يَسْقُطُ سَبْعَ مَرَّاتٍ وَيَقُومُ.»',
    refAr: 'أمثال ٢٤: ١٦',
    textEn: '“For a righteous man may fall seven times and rise again.”',
    refEn: 'Proverbs 24:16',
  },
  {
    id: 'loss_3',
    outcome: 'loss',
    textAr: '«تَشَدَّدْ وَتَشَجَّعْ! لاَ تَرْهَبْ وَلاَ تَرْتَعِبْ لأَنَّ الرَّبَّ إِلَهَكَ مَعَكَ حَيْثُمَا تَذْهَبُ.»',
    refAr: 'يشوع ١: ٩',
    textEn: '“Be strong and of good courage; do not be afraid, for the Lord your God is with you wherever you go.”',
    refEn: 'Joshua 1:9',
  },
  {
    id: 'loss_4',
    outcome: 'loss',
    textAr: '«وَأَمَّا مُنْتَظِرُو الرَّبِّ فَيُجَدِّدُونَ قُوَّةً. يَرْفَعُونَ أَجْنِحَةً كَالنُّسُورِ.»',
    refAr: 'إشعياء ٤٠: ٣١',
    textEn: '“But those who wait on the Lord shall renew their strength; they shall mount up with wings like eagles.”',
    refEn: 'Isaiah 40:31',
  },
  {
    id: 'loss_5',
    outcome: 'loss',
    textAr: '«تَكْفِيكَ نِعْمَتِي، لأَنَّ قُوَّتِي فِي الضَّعْفِ تُكْمَلُ.»',
    refAr: '٢ كورنثوس ١٢: ٩',
    textEn: '“My grace is sufficient for you, for My strength is made perfect in weakness.”',
    refEn: '2 Corinthians 12:9',
  },
  {
    id: 'loss_6',
    outcome: 'loss',
    textAr: '«تَعَالَوْا إِلَيَّ يَا جَمِيعَ الْمُتْعَبِينَ وَالثَّقِيلِي الأَحْمَالِ، وَأَنَا أُرِيحُكُمْ.»',
    refAr: 'متى ١١: ٢٨',
    textEn: '“Come to Me, all you who labor and are heavy laden, and I will give you rest.”',
    refEn: 'Matthew 11:28',
  },
  {
    id: 'loss_7',
    outcome: 'loss',
    textAr: '«الرَّبُّ رَاعِيَّ فَلاَ يُعْوِزُنِي شَيْءٌ.»',
    refAr: 'مزمور ٢٣: ١',
    textEn: '“The Lord is my shepherd; I shall not want.”',
    refEn: 'Psalm 23:1',
  },
  {
    id: 'loss_8',
    outcome: 'loss',
    textAr: '«لاَ تَشْمَتِي بِي يَا عَدُوَّتِي. إِذَا سَقَطْتُ أَقُومُ. إِذَا جَلَسْتُ فِي الظُّلْمَةِ فَالرَّبُّ نُورٌ لِي.»',
    refAr: 'ميخا ٧: ٨',
    textEn: '“Do not rejoice over me, my enemy; when I fall, I will arise; when I sit in darkness, the Lord will be a light to me.”',
    refEn: 'Micah 7:8',
  },
  {
    id: 'loss_9',
    outcome: 'loss',
    textAr: '«لِيُشَدِّدْ قَلْبَكَ وَتَشَجَّعْ وَانْتَظِرِ الرَّبَّ.»',
    refAr: 'مزمور ٢٧: ١٤',
    textEn: '“Wait on the Lord; be of good courage, and He shall strengthen your heart.”',
    refEn: 'Psalm 27:14',
  },
  {
    id: 'loss_10',
    outcome: 'loss',
    textAr: '«كُلُّ الأَشْيَاءِ تَعْمَلُ مَعاً لِلْخَيْرِ لِلَّذِينَ يُحِبُّونَ اللهَ.»',
    refAr: 'رومية ٨: ٢٨',
    textEn: '“And we know that all things work together for good to those who love God.”',
    refEn: 'Romans 8:28',
  },
  {
    id: 'loss_11',
    outcome: 'loss',
    textAr: '«اِطْرَحْ عَلَى الرَّبِّ هَمَّكَ فَهُوَ يَعُولُكَ.»',
    refAr: 'مزمور ٥٥: ٢٢',
    textEn: '“Cast your burden on the Lord, and He shall sustain you.”',
    refEn: 'Psalm 55:22',
  },
  {
    id: 'loss_12',
    outcome: 'loss',
    textAr: '«النُّورُ يُضِيءُ فِي الظُّلْمَةِ، وَالظُّلْمَةُ لَمْ تُدْرِكْهُ.»',
    refAr: 'يوحنا ١: ٥',
    textEn: '“And the light shines in the darkness, and the darkness did not comprehend it.”',
    refEn: 'John 1:5',
  },
];

export function pickRandomBeirutVerse(
  outcome: 'win' | 'loss',
  excludeId?: string | null
): BeirutBibleVerse {
  const pool = BEIRUT_BIBLE_VERSES.filter((v) => v.outcome === outcome);
  const filtered = excludeId && pool.length > 1 ? pool.filter((v) => v.id !== excludeId) : pool;
  const idx = Math.floor(Math.random() * filtered.length);
  return filtered[idx] || BEIRUT_BIBLE_VERSES[0];
}
