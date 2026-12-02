import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const BIKE_SPECS: Array<{ brand: string; model: string; years: string[]; versions: string[]; displacement: string }> = [
  { brand: 'Honda', model: 'CB190R', years: ['2024', '2023', '2022', '2021', '2020', '2019', '2018', '2017', '2016'], versions: ['184cc Repsol / STD (Inyección)', '184cc Edición Especial Tricolor'], displacement: '184cc Repsol / STD' },
  { brand: 'Honda', model: 'Wave 110 S', years: ['2024', '2023', '2022', '2021', '2020'], versions: ['Carburada Estándar'], displacement: '110cc Estándar' },
  { brand: 'Honda', model: 'XR 190L', years: ['2024', '2023', '2022', '2021', '2020'], versions: ['Inyección Electrónica (FI)'], displacement: '184cc PGM-FI' },
  { brand: 'Honda', model: 'CB Twister 250', years: ['2024', '2023', '2022', '2021'], versions: ['Inyección Electrónica (FI)'], displacement: '249cc OHC' },
  { brand: 'Honda', model: 'GL 125', years: ['2024', '2023', '2022', '2021', '2020'], versions: ['Carburada Estándar'], displacement: '124cc Trabajo' },
  { brand: 'Honda', model: 'Navi 110', years: ['2024', '2023', '2022', '2021'], versions: ['Automática CV'], displacement: '109cc Automática' },
  { brand: 'Honda', model: 'XR 150L', years: ['2024', '2023', '2022', '2021'], versions: ['Carburada Estándar'], displacement: '149cc Doble Propósito' },
  { brand: 'Honda', model: 'CB 125F Twister', years: ['2024', '2023', '2022', '2021'], versions: ['4 Velocidades'], displacement: '125cc Urbano' },
  { brand: 'Honda', model: 'X-Blade 160', years: ['2024', '2023', '2022'], versions: ['162cc PGM-FI ABS'], displacement: '162cc FI' },
  { brand: 'Yamaha', model: 'FZ-25', years: ['2024', '2023', '2022', '2021', '2020'], versions: ['249cc Blue Core FI'], displacement: '249cc Blue Core FI' },
  { brand: 'Yamaha', model: 'FZ-S V3 150', years: ['2024', '2023', '2022', '2021', '2020'], versions: ['149cc FI ABS'], displacement: '149cc FI ABS' },
  { brand: 'Yamaha', model: 'YBR 125', years: ['2024', '2023', '2022', '2021'], versions: ['125cc Estándar'], displacement: '125cc Estándar' },
  { brand: 'Yamaha', model: 'MT-03', years: ['2024', '2023', '2022'], versions: ['321cc Bicilíndrica'], displacement: '321cc Twin' },
  { brand: 'Yamaha', model: 'R15 V4', years: ['2024', '2023', '2022'], versions: ['155cc VVA ABS'], displacement: '155cc VVA' },
  { brand: 'Bajaj / Pulsar', model: 'Pulsar NS200 FI', years: ['2024', '2023', '2022', '2021', '2020'], versions: ['199.5cc Triple Spark FI', '199.5cc Carburada'], displacement: '199.5cc Triple Spark 4V' },
  { brand: 'Bajaj / Pulsar', model: 'Pulsar 180', years: ['2023', '2022', '2021'], versions: ['178cc DTS-i'], displacement: '178cc DTS-i' },
  { brand: 'Bajaj / Pulsar', model: 'Pulsar N250', years: ['2024', '2023'], versions: ['249cc FI ABS'], displacement: '249cc FI' },
  { brand: 'Bajaj / Pulsar', model: 'Dominar 400', years: ['2024', '2023', '2022'], versions: ['373cc UG Tourer'], displacement: '373cc UG Tourer' },
  { brand: 'Bajaj / Pulsar', model: 'Boxer 150', years: ['2024', '2023', '2022', '2021'], versions: ['144cc Trabajo'], displacement: '144cc Trabajo' },
  { brand: 'TVS Motor', model: 'Apache RTR 160 4V', years: ['2024', '2023', '2022', '2021'], versions: ['159.7cc FI 4V'], displacement: '159.7cc FI 4V' },
  { brand: 'TVS Motor', model: 'Apache RTR 200', years: ['2024', '2023', '2022'], versions: ['197.7cc Race Edition'], displacement: '197.7cc Race Edition' },
  { brand: 'TVS Motor', model: 'Raider 125', years: ['2024', '2023', '2022'], versions: ['124.8cc 3V'], displacement: '124.8cc Urbano' },
  { brand: 'KTM', model: 'Duke 200', years: ['2024', '2023', '2022', '2021'], versions: ['199.5cc NG ABS'], displacement: '199.5cc NG ABS' },
  { brand: 'KTM', model: 'Duke 390', years: ['2024', '2023', '2022'], versions: ['373cc ABS'], displacement: '373cc ABS' },
  { brand: 'Suzuki', model: 'Gixxer 155', years: ['2024', '2023', '2022', '2021'], versions: ['155cc FI ABS'], displacement: '155cc FI ABS' },
  { brand: 'Suzuki', model: 'GN 125', years: ['2024', '2023', '2022'], versions: ['125cc Clásica'], displacement: '125cc Clásica' },
  { brand: 'Zongshen', model: 'RX3 250', years: ['2024', '2023', '2022'], versions: ['250cc Adventure'], displacement: '250cc Adventure' },
  { brand: 'Lifan', model: 'KPR 200', years: ['2024', '2023', '2022'], versions: ['200cc 6-Vel'], displacement: '200cc 6-Vel' },
];

const INITIAL_PARTS = [
  {
    id: 'nissin-cb190r', brand: 'NISSIN JAPAN', brandGroup: 'nissin', series: 'Línea Hyper Ceramic',
    title: 'Pastillas de Freno Delanteras Cerámicas Premium Nissin', shortTitle: 'Pastillas Delanteras Sinterizadas Nissin Premium',
    oemCode: '06455-KRE-G01', refCode: 'NIS-2P202', sku: 'NIS-06455-KRE', ean: '7891234567890',
    price: 89.90, oldPrice: 105.00, costPrice: 54.00,
    category: 'frenos', subsystem: 'pastillas', axis: 'delantera', compound: 'ceramico',
    stockActual: 12, stockMinimo: 4, warehouseLocation: 'EST-A01',
    compatModels: ['CB190R', 'XR 190L', 'CB Twister 250', 'Wave 110 S', 'Pulsar NS200 FI', 'Apache RTR 160 4V'],
    description: 'Compuesto Cerámico Kevlar de alta resistencia térmica. Larga vida útil y mínimo desgaste del disco original.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuB0rAXdTzvbFjwcBlynV6OGfc98_8p8p4ES-yinwdiw0cx1ZNdnbnB9DeAO_t3WgwHi4Zjz_hn-LR5cbiCmEk4KbgBi8sqkUONDf3DZPWdkJeOtIIr2-KlNASwsxfUIhL1hBaPQ0GF3VU9s2JEJgfV1gjmTdlkPqg8Qa-shjVuBQ6EcFFDwPA8NTlUCc0B1KEZDstB2jzqQOpT_go0BkZnGHQ8KENivTtlqsmVyfQ8'
  },
  {
    id: 'brembo-oro', brand: 'BREMBO SERIE ORO', brandGroup: 'brembo', series: 'Sinterizada SP',
    title: 'Brembo Serie Oro Pastillas Sinterizadas Delanteras', shortTitle: 'Pastillas Sinterizadas Brembo TT/Road Racing',
    oemCode: '06455-KRE-G01', refCode: 'BRE-07HO28', sku: 'BRE-07HO45SP', ean: '8020584074521',
    price: 135.00, oldPrice: 155.00, costPrice: 88.00,
    category: 'frenos', subsystem: 'pastillas', axis: 'delantera', compound: 'sinterizado',
    stockActual: 5, stockMinimo: 3, warehouseLocation: 'EST-A02',
    compatModels: ['CB190R', 'XR 190L', 'Pulsar NS200 FI', 'Duke 200'],
    description: 'Compuesto sinterizado con coeficiente de fricción superior para uso exigente en ruta o tráfico severo.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBm-y-WUrlE3tQhRGqugnr_H2y0-H-csSCnjAWFBxmy9cCzomhoDSnf28A_jaN2EARbjoTmy5gK-jQQYXxBGeZ8eL7T5B2y5GqjdMyAtnc3iIpgkUqKgQD549VOHY1n7VNnVS0lgEqblRZ9ugtRFuSPWMWSoE6P3DseKTsdgNBykQICSyrBioA_Luz0YLPncYMcGJ3f-QdlrgellyLC_dG8_UnKyTj-KkByZMMM680'
  },
  {
    id: 'ferodo-eco', brand: 'FERODO RACING', brandGroup: 'ferodo', series: 'Eco-Friction',
    title: 'Ferodo Eco-Friction Pastillas Delanteras Orgánicas', shortTitle: 'Pastillas Ferodo Eco-Friction Orgánicas',
    oemCode: '06455-KRE-G01', refCode: 'FDB2074EF', sku: 'FER-FDB2074EF', ean: '5016687392104',
    price: 48.00, oldPrice: 58.00, costPrice: 28.00,
    category: 'frenos', subsystem: 'pastillas', axis: 'delantera', compound: 'organico',
    stockActual: 20, stockMinimo: 5, warehouseLocation: 'EST-A03',
    compatModels: ['CB190R', 'Wave 110 S', 'GL 125', 'CB 125F Twister'],
    description: 'Compuesto orgánico sin metales pesados. Excelente tacto para trabajo en delivery urbano e interurbano.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCsjf9LsUAigq3JGYcBPao-1nNXP33Mb8qzEZ3_mK1Z-6nnO5wiEM0StG9Xa0GMWxTdBXw8RwXWzePLKkXr-flE7MAJLKnQggZK7GhqyBjcYutbXnEMQNt_3EdchjJuP_7k9eM3WHyB56nVD1IeKppjHkS5L7LuJBT2K2FEIqxUxN6DriFZjGZVr6Typ9uUqgOPqt7Nl7Y3X6E7Lpm3xSmikg7dwoXuvTix8fsiTis'
  },
  {
    id: 'frasle-semi', brand: 'FRAS-LE BRASIL', brandGroup: 'frasle', series: 'Semi-Metálica',
    title: 'Fras-le Pastillas Delanteras Semi-Metálicas', shortTitle: 'Fras-le Pastillas Semi-Metálicas',
    oemCode: '06455-KRE-G01', refCode: 'FL-881', sku: 'FRA-FL881', ean: '7893026881002',
    price: 38.50, oldPrice: 45.00, costPrice: 21.00,
    category: 'frenos', subsystem: 'pastillas', axis: 'delantera', compound: 'organico',
    stockActual: 18, stockMinimo: 5, warehouseLocation: 'EST-A04',
    compatModels: ['CB190R', 'XR 150L', 'XR 190L', 'Boxer 150'],
    description: 'Fórmula de fricción semi-metálica equilibrada para máxima duración de kilometraje en flotas y trabajo rudo.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDhHwlui9T--EcIG1Ib7Eib_OWXR3MwZGP6dVKEMRQKmTgbrqqQf5SAOSBZR9rt-tkZ1_MHZLekZMPfNallIkpk2iviCgDTc64cdFSJhay4TBwd6f4dC2CM681LfZoC9ZFB7lT2SqN7oKa9l-yaj3N_3F54ARR8i0vNeVAcTKMjcnuioifaoK9MNbIQrDan59PxNzyWxhQu8GKF8dCvYeSihBGM87L5Sgpskvupvic'
  },
  {
    id: 'bendix-moto', brand: 'BENDIX MOTO', brandGroup: 'bendix', series: 'Cerámica',
    title: 'Bendix Moto Pastillas Cerámicas Delanteras', shortTitle: 'Bendix Moto Pastillas Cerámicas',
    oemCode: '06455-KRE-G01', refCode: 'MO-212', sku: 'BDX-MO212', ean: '9312277002124',
    price: 55.00, oldPrice: 65.00, costPrice: 32.00,
    category: 'frenos', subsystem: 'pastillas', axis: 'delantera', compound: 'ceramico',
    stockActual: 8, stockMinimo: 4, warehouseLocation: 'EST-A05',
    compatModels: ['CB190R', 'Pulsar NS200 FI', 'Apache RTR 160 4V'],
    description: 'Bajo desprendimiento de polvo, frenado silencioso y rápida disipación térmica en pendientes pronunciadas.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuC6zSW1uP0K2czY0tGkRohuMGsgh75336rLHPmYFJRML5_EFRJz7FE4z7gub9ljtRCvO1GiJWNjRDJQyUnfw5Bp-m89V4lUnay3X63Gm2PhbGdiTqwCp07uW2GLV8NDFOr4CLOateZjrljXbbjahwsAMEQ1V3PRH4Zq67oxN-9vSeh8pZ5f6gIVtaJYzgIN226VHRKu58SvDqjTceZMmwSJ8IBbb2KK2kbJWkdn_1M'
  },
  {
    id: 'yamaha-fz', brand: 'YAMAHA GENUINE', brandGroup: 'yamaha', series: 'ByBre OEM',
    title: 'Pastillas Delanteras Yamaha FZ-S V3 150', shortTitle: 'Pastillas Delanteras Yamaha FZ-S V3 150',
    oemCode: '2GS-F5805-00', refCode: 'YAM-2GS', sku: 'YAM-2GS-F58', ean: '4521407158050',
    price: 72.00, oldPrice: 82.00, costPrice: 45.00,
    category: 'frenos', subsystem: 'pastillas', axis: 'delantera', compound: 'ceramico',
    stockActual: 9, stockMinimo: 3, warehouseLocation: 'EST-B01',
    compatModels: ['FZ-25', 'FZ-S V3 150', 'YBR 125', 'R15 V4'],
    description: 'Medidas y anclaje de pasador específicos para mordaza ByBre de Yamaha FZ. Incompatible con pinza Nissin de Honda.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAKp3SHNS6aE8Xl5IwlKKs4BiZ06pqkUqL0MJzCpbvCXs0w1_439Rxb4F12YD0qNNQia5wfX3mDdzP6ouMGX8asHwJZWoLHJDHL96EpXex7cxrRD2KEOMfY3ruuc-8jGaQw0OMg7SvW7eTp9NfCSOWkTzRLfp_70Tsk_vnCV49WDWW5GJb2260T88NoNbmBohODsTTRecjCQKR2Zd2Ek-ubcD1fvJh4rLnA5faJoyg'
  },
  {
    id: 'pastillas-traseras-cb190r', brand: 'NISSIN JAPAN', brandGroup: 'nissin', series: 'Eje Trasero OEM',
    title: 'Pastillas de Freno Traseras Cerámicas Nissin Honda CB190R', shortTitle: 'Pastillas Traseras Nissin CB190R',
    oemCode: '06435-K70-601', refCode: 'NIS-2P244', sku: 'NIS-06435-K70', ean: '7891234567911',
    price: 74.00, oldPrice: 85.00, costPrice: 46.00,
    category: 'frenos', subsystem: 'pastillas', axis: 'trasera', compound: 'ceramico',
    stockActual: 10, stockMinimo: 3, warehouseLocation: 'EST-A06',
    compatModels: ['CB190R', 'CB Twister 250'],
    description: 'Pastillas de eje trasero con calce exacto en cáliper posterior Nissin 1 pistón de la CB190R.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDePcwWGVr6mG-wShSK_9ix7XuSXD16mUdrR7lIDn8HYO024k8yq6AGBoyGfrYjeO1xy_SvmohkZ5cSziUM8rXqavbheLrdG0rTlCDQKZCs2PypA7zCene0KvyLxD8QWkGBdv9Bkr0uu2huwT0Zr4WKscznXyCXflIlWx2dO7IhNnWnix-QovKIMwXp0rxMhYxaG94VB0BFAzfbmoWwTJIjuyqV2imrm8R7WAP_ZdU'
  },
  {
    id: 'disco-wave-276', brand: 'NISSIN / WAVE', brandGroup: 'nissin', series: 'Acero SUS420',
    title: 'Disco de Freno Delantero Lobulado Wave 276mm', shortTitle: 'Disco Delantero Wave 276mm',
    oemCode: '45251-K70-601', refCode: 'WAV-276', sku: 'WAV-276-CB190', ean: '7890002764201',
    price: 149.00, oldPrice: 175.00, costPrice: 95.00,
    category: 'frenos', subsystem: 'discos', axis: 'delantera', compound: 'sinterizado',
    stockActual: 2, stockMinimo: 3, warehouseLocation: 'EST-B04',
    compatModels: ['CB190R', 'XR 190L'],
    description: 'Acero inoxidable SUS420 tratado térmicamente. Disipa 30% más temperatura.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuD8yu6hXrUTptLmjVOr5MyDiX6hXIwWlc-6w0KoZ4P5RzN4eCcLLK71UMXK5o2DWPF0cH-a13u9MpBr3NJ0CYEZvwDq3gt8_ZRruw3Bn7vZcMFF8P8rBbvDxJLo2-kV8yNdxkPh_cTSROnfjIdgMd3wD_B1OGUYlsh72xw2nqOUBkm4QGoMqa-6wfQWSttBSlei_n3YMu0Wb1dRgZe4TBTmcc797erVu6RtGWDIs4k'
  },
  {
    id: 'kit-arrastre-did', brand: 'D.I.D JAPÓN', brandGroup: 'did', series: 'Cadena Dorada 428HD',
    title: 'Kit de Arrastre Reforzado DID Cadena Dorada 428HD + Corona + Piñón', shortTitle: 'Kit Arrastre Reforzado D.I.D 428HD (14T + 45T)',
    oemCode: 'DID-428HD-132L', refCode: 'DID-428HD-128L', sku: 'DID-KIT-CB190', ean: '4525516348126',
    price: 175.00, oldPrice: 195.00, costPrice: 112.00,
    category: 'transmision', subsystem: 'transmision', axis: 'trasera', compound: 'sinterizado',
    stockActual: 4, stockMinimo: 3, warehouseLocation: 'EST-C01',
    compatModels: ['CB190R', 'XR 190L', 'CB 125F Twister', 'Pulsar NS200 FI'],
    description: 'Acero al carbono 1045 termo-tratado para alta durabilidad en rutas urbanas y delivery intensivo.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCOfcox9eluN2-a6x0yBG8_MBN4NRH8_fD9hzqBrrx-HvcDPcmrlMBK1FVyoLF0Ei0dW6r8jsv5221pJ5GTCOgE18x9-ZB99ZGcQ8wpG_D0MTf3NE9SlBRJC0Kf5GU3KA_ul4hfpEfIHMOhJKjzE2D2envtloCRNOd7hR_DSmk7I2-LjbPv-vqFSr-57kgaE3F_kCyhbpn6xl_e19_77wRpCUySZ3piodEpm-d8ISw'
  },
  {
    id: 'motul-7100', brand: 'MOTUL FRANCIA', brandGroup: 'motul', series: '100% Sintético Éster',
    title: 'Aceite 100% Sintético Motul 7100 4T 10W-40 1 Litro (Éster)', shortTitle: 'Aceite Sintético Motul 7100 4T 10W-40 (1L)',
    oemCode: 'M7100-10W40', refCode: 'JASO-MA2-1L', sku: 'MOT-7100-1040', ean: '3374650248295',
    price: 54.00, oldPrice: 62.00, costPrice: 36.00,
    category: 'lubricantes', subsystem: 'liquidos', axis: 'delantera', compound: 'ceramico',
    stockActual: 25, stockMinimo: 6, warehouseLocation: 'EST-D01',
    compatModels: ['CB190R', 'Wave 110 S', 'Pulsar NS200 FI', 'FZ-25', 'Apache RTR 160 4V', 'Duke 200'],
    description: 'Protección anti-fricción para embragues húmedos y caja de cambios en tráfico severo de Lima.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDHGrAZYSeQ5T9AGdHxSre489W5wdBbaE3GDd94wg7RVrkpRJJ4IWx2gIjSTQJo_GLBa7XzLWOu1z5V9cIghJE4K9RoFBDrd_ykvbhrnwdMqAoeBznePpJu0sBEsT0FPZo9RhGQj1jkzc9vRW9Ul7OA7QSPliPHDg1B5ixqiDUNgUuEtjI-bVqP9-QZnpPJQO7QUiLWQVUIZAI3dNK0aKXt_6QaUS0ime5PO8tMRbc'
  },
  {
    id: 'motul-dot4', brand: 'MOTUL FRANCIA', brandGroup: 'motul', series: 'Fluido Hidráulico',
    title: 'Líquido de Frenos Sintético DOT 4 (500ml)', shortTitle: 'Líquido de Frenos DOT 4 (500ml)',
    oemCode: 'MOT-DOT4-500', refCode: 'DOT4-245C', sku: 'MOT-DOT4', ean: '3374650005126',
    price: 28.00, oldPrice: 32.00, costPrice: 17.50,
    category: 'lubricantes', subsystem: 'liquidos', axis: 'delantera', compound: 'ceramico',
    stockActual: 30, stockMinimo: 6, warehouseLocation: 'EST-D02',
    compatModels: ['CB190R', 'Pulsar NS200 FI', 'FZ-25', 'Apache RTR 160 4V'],
    description: 'Punto de ebullición seco 245°C. Reemplazo requerido en purga hidráulica de frenos.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDXNkFJpPUYrboz6AsNQ3R5qJqpoKdoMMhemWl79QanYkAdkcDEioxl2HQ2imm7NXYp7K1orzM6rNls7bai2CkcxNa5N7kTX4B7L2DVBSKTqynjUwApaB0f9ww-dVgmHXwUHPxCcjzRbWBr8U2ZGi8iQ-_CFw0AMH8N9i9f0bPt8_VRVOs-euNDGmwZ4uSNIQ3WFftB9KeH7dEdGDc0-E8kxcc4QYVQ10i1s-ht4r8'
  },
  {
    id: 'motul-dot51', brand: 'MOTUL FRANCIA', brandGroup: 'motul', series: 'Fluido Hidráulico ABS',
    title: 'Líquido de Freno Motul DOT 5.1 Sintético (500ml)', shortTitle: 'Líquido de Freno Motul DOT 5.1 (500ml)',
    oemCode: 'MOT-DOT51-500', refCode: 'DOT51-270C', sku: 'MOT-DOT51', ean: '3374650005195',
    price: 32.00, oldPrice: 38.00, costPrice: 20.00,
    category: 'lubricantes', subsystem: 'liquidos', axis: 'delantera', compound: 'sinterizado',
    stockActual: 18, stockMinimo: 5, warehouseLocation: 'EST-D03',
    compatModels: ['CB190R', 'Pulsar NS200 FI', 'FZ-25', 'Duke 200'],
    description: 'Punto de ebullición en seco 270°C. Específico para sistemas ABS y conducción intensa.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCJnYjtVESWWR8rt_nFm48NTEtXgRSGzKLurBhN60EBRbK_rv7iStGaGzgo83kah_ZfEndsKXtkfHDWQ_U0h_FQ3Pylx9KvuahCpu1_6bGUq9gLPd5p-YC5TDksXq9xvBpm9dkblZaEbaCNdHuOuQgV95bZSirS6mzlmxnOqJUERKUo_C9dB49V6L7fuHJQau9bBdPqRY85nKfU1pqL5w5QpEjLMroG-2ySPUrJHak'
  },
  {
    id: 'wurth-cleaner', brand: 'WÜRTH GERMANY', brandGroup: 'wurth', series: 'Químicos de Taller',
    title: 'Limpiador Desengrasante de Frenos Wurth 500ml', shortTitle: 'Limpiador de Frenos Wurth Spray (500ml)',
    oemCode: 'WUR-08901087', refCode: 'WUR-500', sku: 'WUR-500ML', ean: '4045989108702',
    price: 24.50, oldPrice: 29.00, costPrice: 14.00,
    category: 'lubricantes', subsystem: 'liquidos', axis: 'delantera', compound: 'ceramico',
    stockActual: 25, stockMinimo: 5, warehouseLocation: 'EST-D04',
    compatModels: ['CB190R', 'Wave 110 S', 'Pulsar NS200 FI', 'FZ-25', 'Apache RTR 160 4V'],
    description: 'Evaporación ultra-rápida sin dejar residuos que contaminen el nuevo compuesto cerámico.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuA7FqgcDUWq0sijvzrVFOZMlGa_5Zs62j0hAKXW-8_ZTZhWn5fNyXDqIkSke9zKYTPfUNd9iumFXoX08ZNvRnPhsu5kyXUpWPoj5nTRAXDAcY3-yHg7pbUsbdnFyKnZwUSNtueu-p3sQBn44r_mzemdHQ5c4wUBTqRNUO4pGQrk_nkeQ2tTv7C9oKhiDoZZ7iSer2haYjj8pDau9MWjNYoF2zHcQmvWra_FMTQLAho'
  },
  {
    id: 'filtro-aire-honda', brand: 'HONDA GENUINE', brandGroup: 'honda', series: 'Filtro Viscoso OEM',
    title: 'Filtro de Aire Original Honda de Alto Flujo Viscoso', shortTitle: 'Filtro de Aire Original Honda CB190R',
    oemCode: '17211-K70-600', refCode: 'HON-17211', sku: 'HON-17211-K70', ean: '4571123456011',
    price: 38.50, oldPrice: 45.00, costPrice: 22.00,
    category: 'filtros', subsystem: 'filtros', axis: 'delantera', compound: 'organico',
    stockActual: 15, stockMinimo: 4, warehouseLocation: 'EST-E01',
    compatModels: ['CB190R'],
    description: 'Retención de partículas microscópicas de polvo y polución sin reducir la entrada de aire al inyector.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAEtRVAKPwPfwH2RamH-FzGzjC_ecN6nAyR5KsXrNfwI3CbEjqyiirMgj6uMol21N0I0mHN-GXKxbh96TmRIr8MhSDkO1haJ1iKWiWy9tf8xQlJKOmblw8uBt9rc87hhOiFngy7v-2p3-jqZ_4jswgZi3bvHEiwLgUkVZtFJr5gN0r5Nw7Qz0BRAglBQOZ4Q9HVhQuj8fFG1BFRgPVrRpjB1hDykAlz8209W3bYix0'
  },
  {
    id: 'kit-afinamiento-10k', brand: 'H&J MOTORS KIT', brandGroup: 'honda', series: 'Combo 10,000 km (-12%)',
    title: 'Kit de Mantenimiento Preventivo 10,000 km Honda CB190R', shortTitle: 'Kit Afinamiento 10,000 km (NGK + Motul + Filtros)',
    oemCode: 'KIT-10K-CB190', refCode: 'CB190-MANT10K', sku: 'KIT-10K-CB190', ean: '7750001001901',
    price: 152.00, oldPrice: 173.00, costPrice: 98.00,
    category: 'filtros', subsystem: 'filtros', axis: 'delantera', compound: 'ceramico',
    stockActual: 10, stockMinimo: 3, warehouseLocation: 'EST-E02',
    compatModels: ['CB190R'],
    description: 'Incluye bujía NGK Iridium, aceite Motul 7100 10W-40, filtro de aceite y filtro de aire OEM en combo con 12% de descuento.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuC5v1BYBsF4835LltOg8DZzdV5esrrOWxmpYOYMBR3bFLA1UasNAOIU9dk_rl956erXNyNpfcsn9dxz2Z6xrTXr9dD2lP7ZKjZFLQ1s7QyxLgJhVleEG14HRuzQE0EHVBgY8eENpAW2JwIP0tovFRsN92RQtC0GwWRruPY0GOSgWhShC5t1FprnrsH6dvnPNPocPoaDSoH2ClFHQdQ0daU_gN3Ll4lD_B27WODHnTc'
  },
  {
    id: 'kit-bujia-filtro', brand: 'NGK + HONDA OEM', brandGroup: 'honda', series: 'Combo 12,000 km',
    title: 'Kit Bujía NGK CPR8EA-9 + Filtro Aire OEM CB190R', shortTitle: 'Kit Bujía NGK + Filtro Aire OEM',
    oemCode: 'KIT-58-CB190', refCode: 'CPR8EA-9-KIT', sku: 'KIT-58-CB190', ean: '7750001000584',
    price: 58.00, oldPrice: 68.00, costPrice: 36.00,
    category: 'filtros', subsystem: 'filtros', axis: 'delantera', compound: 'organico',
    stockActual: 14, stockMinimo: 4, warehouseLocation: 'EST-E03',
    compatModels: ['CB190R'],
    description: 'Reemplazo reglamentario de los 12,000 km: Bujía NGK CPR8EA-9 calibrada 0.8-0.9mm + filtro de aire original.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCO8t552TkDQnXa2Zvtuj-9kyWGASqQ_6eelI5e4dCvye6mPzfXL4zGTpozLTHHvo8ATlzgwU9egzRKYhU7PBxIzzl4tebZ2ck2dujH6bgq26GRihEmNkdH1UGir7mrTjMishJkaAleo1__pq4Mh37mPOWuo_KNtyubN8ObfCJpj0P8KnmhlSOqP7cHg1AMwCG2MjBCpgIVNK77U7g2KkyM4nNZ8B-YlcovZ1elPnQ'
  },
  {
    id: 'discos-embrague-fcc', brand: 'FCC / HONDA OEM', brandGroup: 'honda', series: 'Grupo Térmico',
    title: 'Kit Discos de Embrague Fricción FCC + Separadores OEM', shortTitle: 'Kit Discos de Embrague FCC CB190R',
    oemCode: '22201-KRE-G01', refCode: 'FCC-CB190', sku: 'FCC-22201-KRE', ean: '7750002220109',
    price: 118.00, oldPrice: 135.00, costPrice: 72.00,
    category: 'motor', subsystem: 'motor', axis: 'delantera', compound: 'sinterizado',
    stockActual: 7, stockMinimo: 3, warehouseLocation: 'EST-F01',
    compatModels: ['CB190R', 'XR 190L'],
    description: 'Discos de pasta de alta fricción FCC Japón resistentes a fatiga térmica en tráfico urbano.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAazwxc2qnyRS_OEwH3INDQ4N-kWPYLWvWUZfAwPAI48aD6zij9-lGIrl9RRuKYIiG2E9jCRd64AckjE24AJ8bEJgmIAZlP3ird_XKT6MFc5pRvaAGduhHKEPUwwtfImBEUItTWCnVFoH95xGP3_qAfOZDEgmr8Zm2Z5CE-EU-u216Fd_4tToXbPdavbh_LK7b0oKrYsYMhny6xtBhcAFVbZDWYDfuhHFyfmITEHu8'
  },
  {
    id: 'bateria-yuasa', brand: 'YUASA JAPAN', brandGroup: 'yuasa', series: '12V Gel Sellada',
    title: 'Batería Sellada de Gel Yuasa YTX5L-BS 12V 5Ah', shortTitle: 'Batería Gel Yuasa 12V YTX5L-BS',
    oemCode: '31500-KRE-G01', refCode: 'YTX5L-BS', sku: 'YUA-YTX5L', ean: '048493120554',
    price: 145.00, oldPrice: 165.00, costPrice: 92.00,
    category: 'electricidad', subsystem: 'electricidad', axis: 'delantera', compound: 'ceramico',
    stockActual: 11, stockMinimo: 3, warehouseLocation: 'EST-G01',
    compatModels: ['CB190R', 'Wave 110 S', 'XR 150L', 'Pulsar NS200 FI'],
    description: 'Batería AGM/Gel libre de mantenimiento, lista para instalar con alto poder de arranque en frío.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDdEOmQYi4uirHDzwi3o-RLbLy9xm8FbpzLKEb7LJL9it0IVByIi8_Oh_Dngqu6VQ-64lqEK9f9eBHF7xNkDqqArzA2xYG3ZBO5teEBKeu-YQwXSzItvsaqFMdNM_gyLE8JeQPu0CMgGyvQoywhn03jCgagmpWtkkvCde2Ur5jDU6xd7jCEA6oMHRAeLGf9_OLZVsSacCJCO-FyEQLccmMbqtmkOU3DYTywbDyk2_8'
  },
  {
    id: 'retenes-showa', brand: 'SHOWA / KYB', brandGroup: 'showa', series: 'Chasis & Suspensión',
    title: 'Kit Retenes y Guardapolvos de Suspensión Invertida Showa 37mm', shortTitle: 'Retenes Suspensión Showa 37mm',
    oemCode: '51490-K70-601', refCode: 'SHW-37-KIT', sku: 'SHW-51490-K70', ean: '4580003706019',
    price: 64.00, oldPrice: 75.00, costPrice: 38.00,
    category: 'suspension', subsystem: 'suspension', axis: 'delantera', compound: 'organico',
    stockActual: 9, stockMinimo: 3, warehouseLocation: 'EST-H01',
    compatModels: ['CB190R', 'CB Twister 250'],
    description: 'Doble labio de sellado de alta resistencia para barras invertidas Showa sin fugas de aceite.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuABU0wQTkfdbVprVzDwoY8l_efvUaOZMEhecKPeGiQNHWjL1xCoyl-MzfidXe1s0fM2mRXMECOQ0c3DHP-EQsQ2Qd2jRglfGfvCspjx-B3d-IYsLDGoFl9jkte0LYo5qTIbTkiLq2rM_vi4nChDjcYz4_Orf1cjJM4_k4FHwwo6g2KY1qRL9NRpl_JU8N7yqRzPXizRx_mDLIR5-grYDwm40b9kefl5AY8Z6velLzk'
  },
  {
    id: 'kit-herramientas-taller', brand: 'H&J MOTORS PRO', brandGroup: 'taller', series: 'Accesorios de Taller',
    title: 'Kit Llave Torquímetro + Calibrador de Bujías & Pastillas', shortTitle: 'Kit Torquímetro & Calibrador Taller',
    oemCode: 'ACC-TORQ-22NM', refCode: 'PRO-TORQ-01', sku: 'ACC-PRO-TORQ', ean: '7750009901012',
    price: 129.00, oldPrice: 149.00, costPrice: 79.00,
    category: 'accesorios', subsystem: 'accesorios', axis: 'delantera', compound: 'sinterizado',
    stockActual: 0, stockMinimo: 2, warehouseLocation: 'EST-J01',
    compatModels: ['CB190R', 'Wave 110 S', 'Pulsar NS200 FI', 'FZ-25', 'Apache RTR 160 4V', 'Duke 200'],
    description: 'Herramienta calibrada de 5 a 60 Nm ideal para montaje seguro de pernos de mordaza y transmisión.',
    imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCksOiACZKYfKZgLHd2rBIe3ObW2HX1H8kcTX5aKQMOV4rtv0ELxykXTEUb1EinAoA3An5O8U6us-lMJGXkDcAMIinAIzwBRNQW3NxGgjJhT9fpPoSGVzDGzrCTuUdvVgFdrfpk-WvDbbasxIi8jclClyJnhU9DPD0WrwcrZQnoPa14CK2iSXTj5-U3zQ9EgyIGaw1PZbbEMlcx7JnKxxbV_5Q2foh1kdnU36Ajr70'
  }
];

async function main() {
  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD;
  const sellerPassword = process.env.INITIAL_SELLER_PASSWORD;
  if (process.env.NODE_ENV === 'production' && (
    !adminPassword || adminPassword.length < 12 || adminPassword === 'AdminHJ2026!' ||
    !sellerPassword || sellerPassword.length < 12 || sellerPassword === 'VendedorHJ2026!'
  )) {
    throw new Error('Configura contraseñas iniciales privadas de al menos 12 caracteres.');
  }
  const adminHash = await bcrypt.hash(adminPassword ?? 'AdminHJ2026!', 10);
  const sellerHash = await bcrypt.hash(sellerPassword ?? 'VendedorHJ2026!', 10);

  const admin = await prisma.staffUser.upsert({
    where: { email: 'admin@repuestoshj.pe' },
    update: {},
    create: {
      fullName: 'Administrador H&J Motors',
      email: 'admin@repuestoshj.pe',
      username: 'admin',
      phone: '+51 917768616',
      passwordHash: adminHash,
      role: 'ADMIN',
      status: 'ACTIVO',
    },
  });

  const seller = await prisma.staffUser.upsert({
    where: { email: 'vendedor@repuestoshj.pe' },
    update: {},
    create: {
      fullName: 'Carlos Paredes (Vendedor)',
      email: 'vendedor@repuestoshj.pe',
      username: 'vendedor',
      phone: '+51 987 654 322',
      passwordHash: sellerHash,
      role: 'VENDEDOR',
      status: 'ACTIVO',
    },
  });

  await prisma.storeSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      storeName: 'Tienda de Repuestos H&J Motors',
      domainName: 'Repuestos H&J',
      domainUrl: 'repuestoshj.pe',
      whatsappNumber: '51917768616',
      whatsappDisplay: '+51 917768616',
      whatsappTemplate: 'Hola *Tienda de Repuestos H&J Motors*, deseo realizar el siguiente pedido desde Repuestos H&J:',
      address: 'Av. Nicolás Arriola 1480, La Victoria, Lima',
      ruc: '20609845123',
      hours: 'Lun - Sáb: 8:30 am - 7:00 pm',
      shippingRatesJson: JSON.stringify([
        { id: 'store-pickup', label: 'Retiro en Tienda H&J Motors (La Victoria)', cost: 0 },
        { id: 'olva', label: 'Olva Courier Lima Metropolitana', cost: 9 },
        { id: 'express', label: 'Despacho Express Hoy en Moto', cost: 14 },
      ]),
      paymentAccountsJson: JSON.stringify({
        yape: { titular: 'Tienda de Repuestos H&J Motors', numero: '987 654 321' },
        plin: { titular: 'Tienda de Repuestos H&J Motors', numero: '987 654 321' },
        bcp: { cuenta: '193-98451230-0-45', cci: '00219300984512304518' },
      }),
      couponsJson: JSON.stringify([
        { code: 'HJ10', percent: 10, active: true },
        { code: 'MOTO15', fixed: 15, active: true },
      ]),
    },
  });

  const bikeMap = new Map<string, string>();
  for (const spec of BIKE_SPECS) {
    const b = await prisma.bikeModel.upsert({
      where: { model: spec.model },
      update: {
        brand: spec.brand,
        yearsJson: JSON.stringify(spec.years),
        versionsJson: JSON.stringify(spec.versions),
        displacement: spec.displacement,
      },
      create: {
        brand: spec.brand,
        model: spec.model,
        yearsJson: JSON.stringify(spec.years),
        versionsJson: JSON.stringify(spec.versions),
        displacement: spec.displacement,
      },
    });
    bikeMap.set(spec.model, b.id);
  }

  for (const item of INITIAL_PARTS) {
    const exists = await prisma.part.findUnique({ where: { id: item.id } });
    if (!exists) {
      await prisma.part.create({
        data: {
          id: item.id,
          sku: item.sku,
          oemCode: item.oemCode,
          refCode: item.refCode,
          ean: item.ean,
          brand: item.brand,
          brandGroup: item.brandGroup,
          series: item.series,
          title: item.title,
          shortTitle: item.shortTitle,
          category: item.category,
          subsystem: item.subsystem,
          axis: item.axis,
          compound: item.compound,
          price: item.price,
          oldPrice: item.oldPrice,
          costPrice: item.costPrice,
          description: item.description,
          imageUrl: item.imageUrl,
          isActive: true,
          inventory: {
            create: {
              stockActual: item.stockActual,
              stockMinimo: item.stockMinimo,
              warehouseLocation: item.warehouseLocation,
            },
          },
          kardexMovements: item.stockActual > 0 ? {
            create: {
              userId: admin.id,
              type: 'INGRESO_STOCK',
              qty: item.stockActual,
              stockBefore: 0,
              stockAfter: item.stockActual,
              reason: 'Inventario inicial Tienda de Repuestos H&J Motors',
            },
          } : undefined,
        },
      });
    }

    for (const modelName of item.compatModels) {
      const bikeId = bikeMap.get(modelName);
      if (bikeId) {
        await prisma.partCompatibility.upsert({
          where: { partId_bikeModelId: { partId: item.id, bikeModelId: bikeId } },
          update: {},
          create: { partId: item.id, bikeModelId: bikeId },
        });
      }
    }
  }

  // Venta de muestra inicial registrada para visibilidad inmediata del Dashboard
  const sampleExists = await prisma.sale.findUnique({ where: { saleCode: 'VTA-2026-0001' } });
  if (!sampleExists) {
    const part = await prisma.part.findUnique({ where: { id: 'nissin-cb190r' }, include: { inventory: true } });
    if (part && part.inventory && part.inventory.stockActual >= 2) {
      const before = part.inventory.stockActual;
      const after = before - 1;
      const sale = await prisma.sale.create({
        data: {
          saleCode: 'VTA-2026-0001',
          sellerId: seller.id,
          channel: 'WHATSAPP',
          status: 'ENTREGADA',
          customerName: 'Juan Carlos Mendoza',
          customerPhone: '+51 917768616',
          customerBike: 'Honda CB190R 2022',
          paymentMethod: 'YAPE',
          paymentRef: 'OP-842918',
          shippingMethod: 'Retiro en Tienda H&J Motors',
          shippingCost: 0,
          subtotal: part.price,
          discount: 0,
          total: part.price,
          notes: 'Venta derivada desde catálogo web hacia WhatsApp',
          items: {
            create: {
              partId: part.id,
              partTitle: part.title,
              sku: part.sku,
              oemCode: part.oemCode,
              qty: 1,
              unitPrice: part.price,
              costPrice: part.costPrice,
              lineTotal: part.price,
            },
          },
        },
      });
      await prisma.inventoryItem.update({ where: { partId: part.id }, data: { stockActual: after } });
      await prisma.kardexMovement.create({
        data: {
          partId: part.id,
          userId: seller.id,
          saleId: sale.id,
          type: 'SALIDA_VENTA',
          qty: 1,
          stockBefore: before,
          stockAfter: after,
          reason: `Venta ${sale.saleCode} (WHATSAPP)`,
        },
      });
    }
  }

  // Catálogo inicial de Servicios ofrecidos por H&J Motors (administrado por ADMIN)
  const INITIAL_SERVICES = [
    {
      code: 'SRV-MANT-01',
      name: 'Mantenimiento Preventivo General',
      category: 'MANTENIMIENTO',
      description: 'Lavado de filtro de aire, calibración de cadena, revisión de frenos, luces, ajuste de tornillería y engrase general.',
      basePrice: 65.00,
      estimatedMinutes: 60,
    },
    {
      code: 'SRV-ACE-02',
      name: 'Cambio de Aceite + Filtro de Aceite',
      category: 'MANTENIMIENTO',
      description: 'Drenado completo de cárter, reemplazo de filtro y limpieza de tamiz con torque calibrado de fábrica.',
      basePrice: 25.00,
      estimatedMinutes: 25,
    },
    {
      code: 'SRV-FRE-03',
      name: 'Cambio de Pastillas y Purgado de Frenos',
      category: 'REPARACION',
      description: 'Desmontaje de caliper, limpieza de pistones, cambio de pastillas/zapatas y purgado hidráulico DOT 4.',
      basePrice: 35.00,
      estimatedMinutes: 40,
    },
    {
      code: 'SRV-AFIN-04',
      name: 'Afinamiento Electrónico / Limpieza Inyector',
      category: 'MANTENIMIENTO',
      description: 'Limpieza ultrasónica de inyector o carburador, calibración de válvulas, cambio de bujía y escaneo.',
      basePrice: 95.00,
      estimatedMinutes: 90,
    },
    {
      code: 'SRV-ELEC-05',
      name: 'Diagnóstico y Reparación Sistema Eléctrico',
      category: 'DIAGNOSTICO',
      description: 'Prueba de estator, regulador de voltaje, batería, bobina de alta y cableado general.',
      basePrice: 50.00,
      estimatedMinutes: 50,
    },
    {
      code: 'SRV-SUSP-06',
      name: 'Cambio de Retenes y Aceite de Telescópicas',
      category: 'REPARACION',
      description: 'Desarme de barras delanteras, cambio de retenes originales y dosificación exacta de aceite hidráulico.',
      basePrice: 110.00,
      estimatedMinutes: 120,
    },
  ];

  const seededServices = new Map<string, { id: string; name: string; category: string; basePrice: number }>();
  for (const s of INITIAL_SERVICES) {
    const rec = await prisma.serviceCatalog.upsert({
      where: { code: s.code },
      update: { name: s.name, category: s.category, description: s.description, basePrice: s.basePrice, estimatedMinutes: s.estimatedMinutes },
      create: s,
    });
    seededServices.set(s.code, rec);
  }

  // Operaciones financieras iniciales (Compras/Inversión y Servicios) para poblar Reportes Semanal (Lun-Dom) y Mensual
  const now = new Date();
  const dayOfWeek = now.getDay();
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const mondayMorning = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon, 10, 30, 0, 0);
  const todayMorning = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 11, 15, 0, 0);

  const samplePurchases = [
    {
      purchaseCode: 'CMP-2026-0001',
      userId: admin.id,
      category: 'MERCADERIA',
      description: 'Compra lote Pastillas Nissin / Kits de Arrastre DID',
      supplier: 'Importadora MotoParts Lima S.A.C.',
      qty: 12,
      unitCost: 48.00,
      totalCost: 576.00,
      paymentMethod: 'YAPE',
      occurredAt: mondayMorning,
    },
    {
      purchaseCode: 'CMP-2026-0002',
      userId: admin.id,
      category: 'INSUMOS',
      description: 'Compra de limpiafrenos, grasa de litio y guantes nitrilo taller',
      supplier: 'Ferretería Industrial Arriola',
      qty: 10,
      unitCost: 14.50,
      totalCost: 145.00,
      paymentMethod: 'EFECTIVO',
      occurredAt: todayMorning,
    },
  ];

  for (const p of samplePurchases) {
    await prisma.purchaseExpense.upsert({
      where: { purchaseCode: p.purchaseCode },
      update: {},
      create: p,
    });
  }

  const srvMant = seededServices.get('SRV-MANT-01');
  const srvAfin = seededServices.get('SRV-AFIN-04');
  if (srvMant && srvAfin) {
    const sampleOrders = [
      {
        orderCode: 'SRV-2026-0001',
        serviceId: srvMant.id,
        serviceName: srvMant.name,
        serviceCategory: srvMant.category,
        performerId: seller.id,
        customerName: 'Diego Quispe Ramos',
        customerPhone: '+51 984 112 233',
        customerBike: 'Honda CB190R 2022 · Placa 4921-AB',
        paymentMethod: 'EFECTIVO',
        price: srvMant.basePrice,
        discount: 0,
        total: srvMant.basePrice,
        status: 'COMPLETADO',
        notes: 'Servicio completo realizado en bahía 1.',
        createdAt: mondayMorning,
      },
      {
        orderCode: 'SRV-2026-0002',
        serviceId: srvAfin.id,
        serviceName: srvAfin.name,
        serviceCategory: srvAfin.category,
        performerId: admin.id,
        customerName: 'Marco Antonio Silva',
        customerPhone: '+51 977 554 310',
        customerBike: 'Bajaj Pulsar NS200 FI · Placa 8832-CD',
        paymentMethod: 'YAPE',
        paymentRef: 'OP-991042',
        price: srvAfin.basePrice,
        discount: 0,
        total: srvAfin.basePrice,
        status: 'COMPLETADO',
        notes: 'Limpieza de inyector y calibración de válvulas.',
        createdAt: todayMorning,
      },
    ];

    for (const o of sampleOrders) {
      await prisma.serviceOrder.upsert({
        where: { orderCode: o.orderCode },
        update: {},
        create: { ...o, updatedAt: o.createdAt },
      });
    }
  }

  console.log('Seed completado: Tienda de Repuestos H&J Motors lista.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
