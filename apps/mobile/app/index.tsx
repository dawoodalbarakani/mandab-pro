import { useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ar, en, type Locale } from '@mandab/i18n';
export default function HomeScreen() {
  const [locale, setLocale] = useState<Locale>('ar');
  const t = locale === 'ar' ? ar : en;
  const metrics = [
    { label: t.totalAssets, icon: '▣' },
    { label: t.assignedCustody, icon: '♙' },
    { label: t.inventoryItems, icon: '▤' },
    { label: t.pendingAudits, icon: '▥' },
  ];
  const modules = [
    {
      label: t.assets,
      desc: locale === 'ar' ? 'سجل الأصول والترقيم' : 'Register and identify assets',
      icon: '▣',
    },
    {
      label: t.custody,
      desc: locale === 'ar' ? 'تسليم واستلام المسؤولية' : 'Assign and hand over',
      icon: '♙',
    },
    {
      label: t.inventory,
      desc: locale === 'ar' ? 'حركة الأصناف والأرصدة' : 'Items, movements and balances',
      icon: '▤',
    },
    {
      label: t.audits,
      desc: locale === 'ar' ? 'الجرد ومطابقة الموجودات' : 'Count and reconcile',
      icon: '▥',
    },
  ];
  return (
    <SafeAreaView style={[s.safe, { direction: locale === 'ar' ? 'rtl' : 'ltr' }]}>
      <StatusBar barStyle="dark-content" />
      <ScrollView contentContainerStyle={s.page}>
        <View style={s.header}>
          <View style={s.brand}>
            <View style={s.logo}>
              <Text style={s.logoText}>M</Text>
            </View>
            <View>
              <Text style={s.brandName}>
                MANDAB <Text style={s.pro}>Pro</Text>
              </Text>
              <Text style={s.brandSub}>HOSPITAL OPERATIONS</Text>
            </View>
          </View>
          <TouchableOpacity style={s.lang} onPress={() => setLocale(locale === 'ar' ? 'en' : 'ar')}>
            <Text style={s.langText}>{t.language}</Text>
          </TouchableOpacity>
        </View>
        <View style={s.welcome}>
          <Text style={s.eyebrow}>
            ● {locale === 'ar' ? 'منصة إدارة المستشفى' : 'HOSPITAL MANAGEMENT PLATFORM'}
          </Text>
          <Text style={s.title}>{t.welcome}</Text>
          <Text style={s.subtitle}>{t.subtitle}</Text>
        </View>
        <View style={s.banner}>
          <Text style={s.bannerTitle}>{t.setupTitle}</Text>
          <Text style={s.bannerBody}>{t.setupBody}</Text>
          <Text style={s.bannerHint}>
            ⌖{' '}
            {locale === 'ar'
              ? 'أضف الأقسام والمواقع للبدء'
              : 'Add departments and locations to begin'}
          </Text>
        </View>
        <View style={s.metrics}>
          {metrics.map((m, i) => (
            <View key={m.label} style={s.metric}>
              <View
                style={[
                  s.metricIcon,
                  { backgroundColor: ['#E8F4F2', '#EDF2F8', '#FBF3E7', '#F2EFF8'][i] },
                ]}
              >
                <Text
                  style={{ fontSize: 18, color: ['#087E78', '#557EA9', '#B98335', '#8271A9'][i] }}
                >
                  {m.icon}
                </Text>
              </View>
              <Text style={s.metricLabel}>{m.label}</Text>
              <Text style={s.metricValue}>—</Text>
              <Text style={s.metricNote}>{t.noData}</Text>
            </View>
          ))}
        </View>
        <View style={s.sectionHead}>
          <Text style={s.sectionTitle}>{t.quickAccess}</Text>
          <Text style={s.sectionSub}>{locale === 'ar' ? 'المهام الأساسية' : 'CORE WORKFLOWS'}</Text>
        </View>
        {modules.map((m, i) => (
          <TouchableOpacity key={m.label} style={s.module}>
            <View
              style={[
                s.moduleIcon,
                { backgroundColor: ['#E8F4F2', '#EDF2F8', '#FBF3E7', '#F2EFF8'][i] },
              ]}
            >
              <Text
                style={{ fontSize: 20, color: ['#087E78', '#557EA9', '#B98335', '#8271A9'][i] }}
              >
                {m.icon}
              </Text>
            </View>
            <View style={s.moduleText}>
              <Text style={s.moduleTitle}>{m.label}</Text>
              <Text style={s.moduleDesc}>{m.desc}</Text>
            </View>
            <Text style={s.chevron}>←</Text>
          </TouchableOpacity>
        ))}
        <View style={s.footer}>
          <Text style={s.footerText}>
            MANDAB Pro ·{' '}
            {locale === 'ar' ? 'إدارة الأصول والعُهد والمخزون' : 'Assets, custody & inventory'}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F4F7F8' },
  page: { padding: 20, paddingBottom: 35 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 34,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#142C3D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { fontSize: 23, fontWeight: '800', color: '#fff' },
  brandName: { fontSize: 18, fontWeight: '800', color: '#142C3D' },
  pro: { color: '#087E78' },
  brandSub: { fontSize: 8, letterSpacing: 1.3, color: '#8B9AA4' },
  lang: {
    padding: 9,
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E3EAED',
  },
  langText: { fontSize: 11, color: '#56717D' },
  welcome: { marginBottom: 20 },
  eyebrow: { fontSize: 10, color: '#087E78', marginBottom: 10 },
  title: { fontSize: 23, fontWeight: '700', lineHeight: 34, color: '#183547', textAlign: 'left' },
  subtitle: { fontSize: 12, color: '#84939C', marginTop: 6 },
  banner: { backgroundColor: '#17394A', padding: 18, borderRadius: 13, marginBottom: 18 },
  bannerTitle: { fontSize: 15, fontWeight: '700', color: '#fff', marginBottom: 8 },
  bannerBody: { fontSize: 11, color: '#B5C7CE', lineHeight: 19 },
  bannerHint: { fontSize: 10, color: '#78C5B6', marginTop: 14 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 24 },
  metric: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E3EAED',
    borderRadius: 11,
    padding: 13,
    minHeight: 133,
  },
  metricIcon: {
    width: 33,
    height: 33,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 9,
  },
  metricLabel: { fontSize: 10, color: '#71838F' },
  metricValue: { fontSize: 23, fontWeight: '700', color: '#1D3A4A', marginTop: 4 },
  metricNote: { fontSize: 9, color: '#A0ACB2', marginTop: 2 },
  sectionHead: { marginBottom: 12 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#244151' },
  sectionSub: { fontSize: 9, color: '#91A0A8', marginTop: 3 },
  module: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E9EEF0',
    borderRadius: 10,
    padding: 12,
    marginBottom: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  moduleIcon: {
    width: 38,
    height: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduleText: { flex: 1 },
  moduleTitle: { fontSize: 12, fontWeight: '700', color: '#3B5360' },
  moduleDesc: { fontSize: 9, color: '#96A3AA', marginTop: 4 },
  chevron: { fontSize: 17, color: '#9AA9B0' },
  footer: { borderTopWidth: 1, borderTopColor: '#E5EBED', paddingTop: 15, marginTop: 15 },
  footerText: { fontSize: 9, color: '#9AA7AD', textAlign: 'center' },
});
