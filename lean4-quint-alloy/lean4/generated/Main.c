// Lean compiler output
// Module: Main
// Imports: Init BankTransfer
#include <lean/lean.h>
#if defined(__clang__)
#pragma clang diagnostic ignored "-Wunused-parameter"
#pragma clang diagnostic ignored "-Wunused-label"
#elif defined(__GNUC__) && !defined(__CLANG__)
#pragma GCC diagnostic ignored "-Wunused-parameter"
#pragma GCC diagnostic ignored "-Wunused-label"
#pragma GCC diagnostic ignored "-Wunused-but-set-variable"
#endif
#ifdef __cplusplus
extern "C" {
#endif
lean_object* lean_format_pretty(lean_object*, lean_object*, lean_object*, lean_object*);
LEAN_EXPORT lean_object* _lean_main(lean_object*);
static lean_object* l_main___closed__10;
static lean_object* l_main___closed__19;
static uint8_t l_main___closed__21;
static lean_object* l_main___closed__3;
static lean_object* l_main___closed__12;
lean_object* lean_string_push(lean_object*, uint32_t);
static lean_object* l_main___closed__20;
static lean_object* l_main___closed__16;
static lean_object* l_main___closed__11;
static lean_object* l_main___closed__13;
lean_object* lean_nat_to_int(lean_object*);
static lean_object* l_main___closed__14;
static lean_object* l_main___closed__1;
static lean_object* l_main___closed__25;
static lean_object* l_main___closed__5;
static lean_object* l_main___closed__27;
static lean_object* l_main___closed__4;
static lean_object* l_main___closed__15;
static lean_object* l_main___closed__26;
lean_object* l_IO_print___at_IO_println___spec__1(lean_object*, lean_object*);
static lean_object* l_main___closed__17;
static lean_object* l_main___closed__9;
static lean_object* l_main___closed__6;
lean_object* l_BankTransfer_transfer(lean_object*, uint8_t, uint8_t, lean_object*);
extern lean_object* l_Std_Format_defWidth;
lean_object* lean_nat_abs(lean_object*);
lean_object* l_BankTransfer_Ledger_total(lean_object*);
LEAN_EXPORT lean_object* l_IO_println___at_main___spec__1(lean_object*, lean_object*);
lean_object* l___private_BankTransfer_0__BankTransfer_reprLedger____x40_BankTransfer___hyg_455_(lean_object*, lean_object*);
static lean_object* l_main___closed__8;
uint8_t lean_int_dec_lt(lean_object*, lean_object*);
lean_object* lean_nat_sub(lean_object*, lean_object*);
static lean_object* l_main___closed__23;
static lean_object* l_main___closed__7;
static lean_object* l_main___closed__24;
static lean_object* l_main___closed__22;
static lean_object* l_main___closed__2;
lean_object* lean_string_append(lean_object*, lean_object*);
lean_object* lean_nat_add(lean_object*, lean_object*);
lean_object* l___private_Init_Data_Repr_0__Nat_reprFast(lean_object*);
extern lean_object* l_BankTransfer_initialLedger;
static lean_object* l_main___closed__18;
LEAN_EXPORT lean_object* l_IO_println___at_main___spec__1(lean_object* x_1, lean_object* x_2) {
_start:
{
uint32_t x_3; lean_object* x_4; lean_object* x_5; 
x_3 = 10;
x_4 = lean_string_push(x_1, x_3);
x_5 = l_IO_print___at_IO_println___spec__1(x_4, x_2);
return x_5;
}
}
static lean_object* _init_l_main___closed__1() {
_start:
{
lean_object* x_1; lean_object* x_2; lean_object* x_3; 
x_1 = l_BankTransfer_initialLedger;
x_2 = lean_unsigned_to_nat(0u);
x_3 = l___private_BankTransfer_0__BankTransfer_reprLedger____x40_BankTransfer___hyg_455_(x_1, x_2);
return x_3;
}
}
static lean_object* _init_l_main___closed__2() {
_start:
{
lean_object* x_1; lean_object* x_2; lean_object* x_3; lean_object* x_4; 
x_1 = l_main___closed__1;
x_2 = l_Std_Format_defWidth;
x_3 = lean_unsigned_to_nat(0u);
x_4 = lean_format_pretty(x_1, x_2, x_3, x_3);
return x_4;
}
}
static lean_object* _init_l_main___closed__3() {
_start:
{
lean_object* x_1; 
x_1 = lean_mk_string_unchecked("Initial ledger: ", 16, 16);
return x_1;
}
}
static lean_object* _init_l_main___closed__4() {
_start:
{
lean_object* x_1; lean_object* x_2; lean_object* x_3; 
x_1 = l_main___closed__3;
x_2 = l_main___closed__2;
x_3 = lean_string_append(x_1, x_2);
return x_3;
}
}
static lean_object* _init_l_main___closed__5() {
_start:
{
lean_object* x_1; 
x_1 = lean_mk_string_unchecked(" (total = ", 10, 10);
return x_1;
}
}
static lean_object* _init_l_main___closed__6() {
_start:
{
lean_object* x_1; lean_object* x_2; lean_object* x_3; 
x_1 = l_main___closed__4;
x_2 = l_main___closed__5;
x_3 = lean_string_append(x_1, x_2);
return x_3;
}
}
static lean_object* _init_l_main___closed__7() {
_start:
{
lean_object* x_1; 
x_1 = lean_mk_string_unchecked(")", 1, 1);
return x_1;
}
}
static lean_object* _init_l_main___closed__8() {
_start:
{
lean_object* x_1; lean_object* x_2; 
x_1 = lean_unsigned_to_nat(30u);
x_2 = lean_nat_to_int(x_1);
return x_2;
}
}
static lean_object* _init_l_main___closed__9() {
_start:
{
lean_object* x_1; uint8_t x_2; uint8_t x_3; lean_object* x_4; lean_object* x_5; 
x_1 = l_BankTransfer_initialLedger;
x_2 = 0;
x_3 = 1;
x_4 = l_main___closed__8;
x_5 = l_BankTransfer_transfer(x_1, x_2, x_3, x_4);
return x_5;
}
}
static lean_object* _init_l_main___closed__10() {
_start:
{
lean_object* x_1; 
x_1 = lean_mk_string_unchecked("Transfer 1 failed", 17, 17);
return x_1;
}
}
static lean_object* _init_l_main___closed__11() {
_start:
{
lean_object* x_1; 
x_1 = lean_mk_string_unchecked("After Alice -> Bob (30): ", 25, 25);
return x_1;
}
}
static lean_object* _init_l_main___closed__12() {
_start:
{
lean_object* x_1; lean_object* x_2; 
x_1 = lean_unsigned_to_nat(0u);
x_2 = lean_nat_to_int(x_1);
return x_2;
}
}
static lean_object* _init_l_main___closed__13() {
_start:
{
lean_object* x_1; lean_object* x_2; 
x_1 = lean_unsigned_to_nat(50u);
x_2 = lean_nat_to_int(x_1);
return x_2;
}
}
static lean_object* _init_l_main___closed__14() {
_start:
{
lean_object* x_1; 
x_1 = lean_mk_string_unchecked("Transfer 2 failed", 17, 17);
return x_1;
}
}
static lean_object* _init_l_main___closed__15() {
_start:
{
lean_object* x_1; 
x_1 = lean_mk_string_unchecked("After Bob -> Charlie (50): ", 27, 27);
return x_1;
}
}
static lean_object* _init_l_main___closed__16() {
_start:
{
lean_object* x_1; lean_object* x_2; 
x_1 = lean_unsigned_to_nat(999u);
x_2 = lean_nat_to_int(x_1);
return x_2;
}
}
static lean_object* _init_l_main___closed__17() {
_start:
{
lean_object* x_1; 
x_1 = lean_mk_string_unchecked("Transfer 3 (overdraft 999) rejected as expected!", 48, 48);
return x_1;
}
}
static lean_object* _init_l_main___closed__18() {
_start:
{
lean_object* x_1; 
x_1 = lean_mk_string_unchecked("Unexpected success!", 19, 19);
return x_1;
}
}
static lean_object* _init_l_main___closed__19() {
_start:
{
lean_object* x_1; 
x_1 = lean_mk_string_unchecked("-", 1, 1);
return x_1;
}
}
static lean_object* _init_l_main___closed__20() {
_start:
{
lean_object* x_1; lean_object* x_2; 
x_1 = l_BankTransfer_initialLedger;
x_2 = l_BankTransfer_Ledger_total(x_1);
return x_2;
}
}
static uint8_t _init_l_main___closed__21() {
_start:
{
lean_object* x_1; lean_object* x_2; uint8_t x_3; 
x_1 = l_main___closed__20;
x_2 = l_main___closed__12;
x_3 = lean_int_dec_lt(x_1, x_2);
return x_3;
}
}
static lean_object* _init_l_main___closed__22() {
_start:
{
lean_object* x_1; lean_object* x_2; 
x_1 = l_main___closed__20;
x_2 = lean_nat_abs(x_1);
return x_2;
}
}
static lean_object* _init_l_main___closed__23() {
_start:
{
lean_object* x_1; lean_object* x_2; 
x_1 = l_main___closed__22;
x_2 = l___private_Init_Data_Repr_0__Nat_reprFast(x_1);
return x_2;
}
}
static lean_object* _init_l_main___closed__24() {
_start:
{
lean_object* x_1; lean_object* x_2; lean_object* x_3; 
x_1 = l_main___closed__22;
x_2 = lean_unsigned_to_nat(1u);
x_3 = lean_nat_sub(x_1, x_2);
return x_3;
}
}
static lean_object* _init_l_main___closed__25() {
_start:
{
lean_object* x_1; lean_object* x_2; lean_object* x_3; 
x_1 = l_main___closed__24;
x_2 = lean_unsigned_to_nat(1u);
x_3 = lean_nat_add(x_1, x_2);
return x_3;
}
}
static lean_object* _init_l_main___closed__26() {
_start:
{
lean_object* x_1; lean_object* x_2; 
x_1 = l_main___closed__25;
x_2 = l___private_Init_Data_Repr_0__Nat_reprFast(x_1);
return x_2;
}
}
static lean_object* _init_l_main___closed__27() {
_start:
{
lean_object* x_1; lean_object* x_2; lean_object* x_3; 
x_1 = l_main___closed__19;
x_2 = l_main___closed__26;
x_3 = lean_string_append(x_1, x_2);
return x_3;
}
}
LEAN_EXPORT lean_object* _lean_main(lean_object* x_1) {
_start:
{
lean_object* x_2; uint8_t x_158; 
x_158 = l_main___closed__21;
if (x_158 == 0)
{
lean_object* x_159; 
x_159 = l_main___closed__23;
x_2 = x_159;
goto block_157;
}
else
{
lean_object* x_160; 
x_160 = l_main___closed__27;
x_2 = x_160;
goto block_157;
}
block_157:
{
lean_object* x_3; lean_object* x_4; lean_object* x_5; lean_object* x_6; lean_object* x_7; 
x_3 = l_main___closed__6;
x_4 = lean_string_append(x_3, x_2);
lean_dec(x_2);
x_5 = l_main___closed__7;
x_6 = lean_string_append(x_4, x_5);
x_7 = l_IO_println___at_main___spec__1(x_6, x_1);
if (lean_obj_tag(x_7) == 0)
{
lean_object* x_8; lean_object* x_9; 
x_8 = lean_ctor_get(x_7, 1);
lean_inc(x_8);
lean_dec(x_7);
x_9 = l_main___closed__9;
if (lean_obj_tag(x_9) == 0)
{
lean_object* x_10; lean_object* x_11; 
x_10 = l_main___closed__10;
x_11 = l_IO_println___at_main___spec__1(x_10, x_8);
return x_11;
}
else
{
lean_object* x_12; lean_object* x_13; lean_object* x_14; lean_object* x_15; lean_object* x_16; lean_object* x_17; lean_object* x_18; lean_object* x_19; lean_object* x_20; lean_object* x_21; lean_object* x_22; uint8_t x_23; 
x_12 = lean_ctor_get(x_9, 0);
lean_inc(x_12);
x_13 = lean_unsigned_to_nat(0u);
x_14 = l___private_BankTransfer_0__BankTransfer_reprLedger____x40_BankTransfer___hyg_455_(x_12, x_13);
x_15 = l_Std_Format_defWidth;
x_16 = lean_format_pretty(x_14, x_15, x_13, x_13);
x_17 = l_main___closed__11;
x_18 = lean_string_append(x_17, x_16);
lean_dec(x_16);
x_19 = l_main___closed__5;
x_20 = lean_string_append(x_18, x_19);
x_21 = l_BankTransfer_Ledger_total(x_12);
x_22 = l_main___closed__12;
x_23 = lean_int_dec_lt(x_21, x_22);
if (x_23 == 0)
{
lean_object* x_24; lean_object* x_25; lean_object* x_26; lean_object* x_27; lean_object* x_28; 
x_24 = lean_nat_abs(x_21);
lean_dec(x_21);
x_25 = l___private_Init_Data_Repr_0__Nat_reprFast(x_24);
x_26 = lean_string_append(x_20, x_25);
lean_dec(x_25);
x_27 = lean_string_append(x_26, x_5);
x_28 = l_IO_println___at_main___spec__1(x_27, x_8);
if (lean_obj_tag(x_28) == 0)
{
lean_object* x_29; uint8_t x_30; uint8_t x_31; lean_object* x_32; lean_object* x_33; 
x_29 = lean_ctor_get(x_28, 1);
lean_inc(x_29);
lean_dec(x_28);
x_30 = 1;
x_31 = 2;
x_32 = l_main___closed__13;
x_33 = l_BankTransfer_transfer(x_12, x_30, x_31, x_32);
if (lean_obj_tag(x_33) == 0)
{
lean_object* x_34; lean_object* x_35; 
x_34 = l_main___closed__14;
x_35 = l_IO_println___at_main___spec__1(x_34, x_29);
return x_35;
}
else
{
lean_object* x_36; lean_object* x_37; lean_object* x_38; lean_object* x_39; lean_object* x_40; lean_object* x_41; lean_object* x_42; uint8_t x_43; 
x_36 = lean_ctor_get(x_33, 0);
lean_inc(x_36);
lean_dec(x_33);
x_37 = l___private_BankTransfer_0__BankTransfer_reprLedger____x40_BankTransfer___hyg_455_(x_36, x_13);
x_38 = lean_format_pretty(x_37, x_15, x_13, x_13);
x_39 = l_main___closed__15;
x_40 = lean_string_append(x_39, x_38);
lean_dec(x_38);
x_41 = lean_string_append(x_40, x_19);
x_42 = l_BankTransfer_Ledger_total(x_36);
x_43 = lean_int_dec_lt(x_42, x_22);
if (x_43 == 0)
{
lean_object* x_44; lean_object* x_45; lean_object* x_46; lean_object* x_47; lean_object* x_48; 
x_44 = lean_nat_abs(x_42);
lean_dec(x_42);
x_45 = l___private_Init_Data_Repr_0__Nat_reprFast(x_44);
x_46 = lean_string_append(x_41, x_45);
lean_dec(x_45);
x_47 = lean_string_append(x_46, x_5);
x_48 = l_IO_println___at_main___spec__1(x_47, x_29);
if (lean_obj_tag(x_48) == 0)
{
lean_object* x_49; uint8_t x_50; lean_object* x_51; lean_object* x_52; 
x_49 = lean_ctor_get(x_48, 1);
lean_inc(x_49);
lean_dec(x_48);
x_50 = 0;
x_51 = l_main___closed__16;
x_52 = l_BankTransfer_transfer(x_36, x_50, x_31, x_51);
if (lean_obj_tag(x_52) == 0)
{
lean_object* x_53; lean_object* x_54; 
x_53 = l_main___closed__17;
x_54 = l_IO_println___at_main___spec__1(x_53, x_49);
return x_54;
}
else
{
lean_object* x_55; lean_object* x_56; 
lean_dec(x_52);
x_55 = l_main___closed__18;
x_56 = l_IO_println___at_main___spec__1(x_55, x_49);
return x_56;
}
}
else
{
uint8_t x_57; 
lean_dec(x_36);
x_57 = !lean_is_exclusive(x_48);
if (x_57 == 0)
{
return x_48;
}
else
{
lean_object* x_58; lean_object* x_59; lean_object* x_60; 
x_58 = lean_ctor_get(x_48, 0);
x_59 = lean_ctor_get(x_48, 1);
lean_inc(x_59);
lean_inc(x_58);
lean_dec(x_48);
x_60 = lean_alloc_ctor(1, 2, 0);
lean_ctor_set(x_60, 0, x_58);
lean_ctor_set(x_60, 1, x_59);
return x_60;
}
}
}
else
{
lean_object* x_61; lean_object* x_62; lean_object* x_63; lean_object* x_64; lean_object* x_65; lean_object* x_66; lean_object* x_67; lean_object* x_68; lean_object* x_69; lean_object* x_70; 
x_61 = lean_nat_abs(x_42);
lean_dec(x_42);
x_62 = lean_unsigned_to_nat(1u);
x_63 = lean_nat_sub(x_61, x_62);
lean_dec(x_61);
x_64 = lean_nat_add(x_63, x_62);
lean_dec(x_63);
x_65 = l___private_Init_Data_Repr_0__Nat_reprFast(x_64);
x_66 = l_main___closed__19;
x_67 = lean_string_append(x_66, x_65);
lean_dec(x_65);
x_68 = lean_string_append(x_41, x_67);
lean_dec(x_67);
x_69 = lean_string_append(x_68, x_5);
x_70 = l_IO_println___at_main___spec__1(x_69, x_29);
if (lean_obj_tag(x_70) == 0)
{
lean_object* x_71; uint8_t x_72; lean_object* x_73; lean_object* x_74; 
x_71 = lean_ctor_get(x_70, 1);
lean_inc(x_71);
lean_dec(x_70);
x_72 = 0;
x_73 = l_main___closed__16;
x_74 = l_BankTransfer_transfer(x_36, x_72, x_31, x_73);
if (lean_obj_tag(x_74) == 0)
{
lean_object* x_75; lean_object* x_76; 
x_75 = l_main___closed__17;
x_76 = l_IO_println___at_main___spec__1(x_75, x_71);
return x_76;
}
else
{
lean_object* x_77; lean_object* x_78; 
lean_dec(x_74);
x_77 = l_main___closed__18;
x_78 = l_IO_println___at_main___spec__1(x_77, x_71);
return x_78;
}
}
else
{
uint8_t x_79; 
lean_dec(x_36);
x_79 = !lean_is_exclusive(x_70);
if (x_79 == 0)
{
return x_70;
}
else
{
lean_object* x_80; lean_object* x_81; lean_object* x_82; 
x_80 = lean_ctor_get(x_70, 0);
x_81 = lean_ctor_get(x_70, 1);
lean_inc(x_81);
lean_inc(x_80);
lean_dec(x_70);
x_82 = lean_alloc_ctor(1, 2, 0);
lean_ctor_set(x_82, 0, x_80);
lean_ctor_set(x_82, 1, x_81);
return x_82;
}
}
}
}
}
else
{
uint8_t x_83; 
lean_dec(x_12);
x_83 = !lean_is_exclusive(x_28);
if (x_83 == 0)
{
return x_28;
}
else
{
lean_object* x_84; lean_object* x_85; lean_object* x_86; 
x_84 = lean_ctor_get(x_28, 0);
x_85 = lean_ctor_get(x_28, 1);
lean_inc(x_85);
lean_inc(x_84);
lean_dec(x_28);
x_86 = lean_alloc_ctor(1, 2, 0);
lean_ctor_set(x_86, 0, x_84);
lean_ctor_set(x_86, 1, x_85);
return x_86;
}
}
}
else
{
lean_object* x_87; lean_object* x_88; lean_object* x_89; lean_object* x_90; lean_object* x_91; lean_object* x_92; lean_object* x_93; lean_object* x_94; lean_object* x_95; lean_object* x_96; 
x_87 = lean_nat_abs(x_21);
lean_dec(x_21);
x_88 = lean_unsigned_to_nat(1u);
x_89 = lean_nat_sub(x_87, x_88);
lean_dec(x_87);
x_90 = lean_nat_add(x_89, x_88);
lean_dec(x_89);
x_91 = l___private_Init_Data_Repr_0__Nat_reprFast(x_90);
x_92 = l_main___closed__19;
x_93 = lean_string_append(x_92, x_91);
lean_dec(x_91);
x_94 = lean_string_append(x_20, x_93);
lean_dec(x_93);
x_95 = lean_string_append(x_94, x_5);
x_96 = l_IO_println___at_main___spec__1(x_95, x_8);
if (lean_obj_tag(x_96) == 0)
{
lean_object* x_97; uint8_t x_98; uint8_t x_99; lean_object* x_100; lean_object* x_101; 
x_97 = lean_ctor_get(x_96, 1);
lean_inc(x_97);
lean_dec(x_96);
x_98 = 1;
x_99 = 2;
x_100 = l_main___closed__13;
x_101 = l_BankTransfer_transfer(x_12, x_98, x_99, x_100);
if (lean_obj_tag(x_101) == 0)
{
lean_object* x_102; lean_object* x_103; 
x_102 = l_main___closed__14;
x_103 = l_IO_println___at_main___spec__1(x_102, x_97);
return x_103;
}
else
{
lean_object* x_104; lean_object* x_105; lean_object* x_106; lean_object* x_107; lean_object* x_108; lean_object* x_109; lean_object* x_110; uint8_t x_111; 
x_104 = lean_ctor_get(x_101, 0);
lean_inc(x_104);
lean_dec(x_101);
x_105 = l___private_BankTransfer_0__BankTransfer_reprLedger____x40_BankTransfer___hyg_455_(x_104, x_13);
x_106 = lean_format_pretty(x_105, x_15, x_13, x_13);
x_107 = l_main___closed__15;
x_108 = lean_string_append(x_107, x_106);
lean_dec(x_106);
x_109 = lean_string_append(x_108, x_19);
x_110 = l_BankTransfer_Ledger_total(x_104);
x_111 = lean_int_dec_lt(x_110, x_22);
if (x_111 == 0)
{
lean_object* x_112; lean_object* x_113; lean_object* x_114; lean_object* x_115; lean_object* x_116; 
x_112 = lean_nat_abs(x_110);
lean_dec(x_110);
x_113 = l___private_Init_Data_Repr_0__Nat_reprFast(x_112);
x_114 = lean_string_append(x_109, x_113);
lean_dec(x_113);
x_115 = lean_string_append(x_114, x_5);
x_116 = l_IO_println___at_main___spec__1(x_115, x_97);
if (lean_obj_tag(x_116) == 0)
{
lean_object* x_117; uint8_t x_118; lean_object* x_119; lean_object* x_120; 
x_117 = lean_ctor_get(x_116, 1);
lean_inc(x_117);
lean_dec(x_116);
x_118 = 0;
x_119 = l_main___closed__16;
x_120 = l_BankTransfer_transfer(x_104, x_118, x_99, x_119);
if (lean_obj_tag(x_120) == 0)
{
lean_object* x_121; lean_object* x_122; 
x_121 = l_main___closed__17;
x_122 = l_IO_println___at_main___spec__1(x_121, x_117);
return x_122;
}
else
{
lean_object* x_123; lean_object* x_124; 
lean_dec(x_120);
x_123 = l_main___closed__18;
x_124 = l_IO_println___at_main___spec__1(x_123, x_117);
return x_124;
}
}
else
{
uint8_t x_125; 
lean_dec(x_104);
x_125 = !lean_is_exclusive(x_116);
if (x_125 == 0)
{
return x_116;
}
else
{
lean_object* x_126; lean_object* x_127; lean_object* x_128; 
x_126 = lean_ctor_get(x_116, 0);
x_127 = lean_ctor_get(x_116, 1);
lean_inc(x_127);
lean_inc(x_126);
lean_dec(x_116);
x_128 = lean_alloc_ctor(1, 2, 0);
lean_ctor_set(x_128, 0, x_126);
lean_ctor_set(x_128, 1, x_127);
return x_128;
}
}
}
else
{
lean_object* x_129; lean_object* x_130; lean_object* x_131; lean_object* x_132; lean_object* x_133; lean_object* x_134; lean_object* x_135; lean_object* x_136; 
x_129 = lean_nat_abs(x_110);
lean_dec(x_110);
x_130 = lean_nat_sub(x_129, x_88);
lean_dec(x_129);
x_131 = lean_nat_add(x_130, x_88);
lean_dec(x_130);
x_132 = l___private_Init_Data_Repr_0__Nat_reprFast(x_131);
x_133 = lean_string_append(x_92, x_132);
lean_dec(x_132);
x_134 = lean_string_append(x_109, x_133);
lean_dec(x_133);
x_135 = lean_string_append(x_134, x_5);
x_136 = l_IO_println___at_main___spec__1(x_135, x_97);
if (lean_obj_tag(x_136) == 0)
{
lean_object* x_137; uint8_t x_138; lean_object* x_139; lean_object* x_140; 
x_137 = lean_ctor_get(x_136, 1);
lean_inc(x_137);
lean_dec(x_136);
x_138 = 0;
x_139 = l_main___closed__16;
x_140 = l_BankTransfer_transfer(x_104, x_138, x_99, x_139);
if (lean_obj_tag(x_140) == 0)
{
lean_object* x_141; lean_object* x_142; 
x_141 = l_main___closed__17;
x_142 = l_IO_println___at_main___spec__1(x_141, x_137);
return x_142;
}
else
{
lean_object* x_143; lean_object* x_144; 
lean_dec(x_140);
x_143 = l_main___closed__18;
x_144 = l_IO_println___at_main___spec__1(x_143, x_137);
return x_144;
}
}
else
{
uint8_t x_145; 
lean_dec(x_104);
x_145 = !lean_is_exclusive(x_136);
if (x_145 == 0)
{
return x_136;
}
else
{
lean_object* x_146; lean_object* x_147; lean_object* x_148; 
x_146 = lean_ctor_get(x_136, 0);
x_147 = lean_ctor_get(x_136, 1);
lean_inc(x_147);
lean_inc(x_146);
lean_dec(x_136);
x_148 = lean_alloc_ctor(1, 2, 0);
lean_ctor_set(x_148, 0, x_146);
lean_ctor_set(x_148, 1, x_147);
return x_148;
}
}
}
}
}
else
{
uint8_t x_149; 
lean_dec(x_12);
x_149 = !lean_is_exclusive(x_96);
if (x_149 == 0)
{
return x_96;
}
else
{
lean_object* x_150; lean_object* x_151; lean_object* x_152; 
x_150 = lean_ctor_get(x_96, 0);
x_151 = lean_ctor_get(x_96, 1);
lean_inc(x_151);
lean_inc(x_150);
lean_dec(x_96);
x_152 = lean_alloc_ctor(1, 2, 0);
lean_ctor_set(x_152, 0, x_150);
lean_ctor_set(x_152, 1, x_151);
return x_152;
}
}
}
}
}
else
{
uint8_t x_153; 
x_153 = !lean_is_exclusive(x_7);
if (x_153 == 0)
{
return x_7;
}
else
{
lean_object* x_154; lean_object* x_155; lean_object* x_156; 
x_154 = lean_ctor_get(x_7, 0);
x_155 = lean_ctor_get(x_7, 1);
lean_inc(x_155);
lean_inc(x_154);
lean_dec(x_7);
x_156 = lean_alloc_ctor(1, 2, 0);
lean_ctor_set(x_156, 0, x_154);
lean_ctor_set(x_156, 1, x_155);
return x_156;
}
}
}
}
}
lean_object* initialize_Init(uint8_t builtin, lean_object*);
lean_object* initialize_BankTransfer(uint8_t builtin, lean_object*);
static bool _G_initialized = false;
LEAN_EXPORT lean_object* initialize_Main(uint8_t builtin, lean_object* w) {
lean_object * res;
if (_G_initialized) return lean_io_result_mk_ok(lean_box(0));
_G_initialized = true;
res = initialize_Init(builtin, lean_io_mk_world());
if (lean_io_result_is_error(res)) return res;
lean_dec_ref(res);
res = initialize_BankTransfer(builtin, lean_io_mk_world());
if (lean_io_result_is_error(res)) return res;
lean_dec_ref(res);
l_main___closed__1 = _init_l_main___closed__1();
lean_mark_persistent(l_main___closed__1);
l_main___closed__2 = _init_l_main___closed__2();
lean_mark_persistent(l_main___closed__2);
l_main___closed__3 = _init_l_main___closed__3();
lean_mark_persistent(l_main___closed__3);
l_main___closed__4 = _init_l_main___closed__4();
lean_mark_persistent(l_main___closed__4);
l_main___closed__5 = _init_l_main___closed__5();
lean_mark_persistent(l_main___closed__5);
l_main___closed__6 = _init_l_main___closed__6();
lean_mark_persistent(l_main___closed__6);
l_main___closed__7 = _init_l_main___closed__7();
lean_mark_persistent(l_main___closed__7);
l_main___closed__8 = _init_l_main___closed__8();
lean_mark_persistent(l_main___closed__8);
l_main___closed__9 = _init_l_main___closed__9();
lean_mark_persistent(l_main___closed__9);
l_main___closed__10 = _init_l_main___closed__10();
lean_mark_persistent(l_main___closed__10);
l_main___closed__11 = _init_l_main___closed__11();
lean_mark_persistent(l_main___closed__11);
l_main___closed__12 = _init_l_main___closed__12();
lean_mark_persistent(l_main___closed__12);
l_main___closed__13 = _init_l_main___closed__13();
lean_mark_persistent(l_main___closed__13);
l_main___closed__14 = _init_l_main___closed__14();
lean_mark_persistent(l_main___closed__14);
l_main___closed__15 = _init_l_main___closed__15();
lean_mark_persistent(l_main___closed__15);
l_main___closed__16 = _init_l_main___closed__16();
lean_mark_persistent(l_main___closed__16);
l_main___closed__17 = _init_l_main___closed__17();
lean_mark_persistent(l_main___closed__17);
l_main___closed__18 = _init_l_main___closed__18();
lean_mark_persistent(l_main___closed__18);
l_main___closed__19 = _init_l_main___closed__19();
lean_mark_persistent(l_main___closed__19);
l_main___closed__20 = _init_l_main___closed__20();
lean_mark_persistent(l_main___closed__20);
l_main___closed__21 = _init_l_main___closed__21();
l_main___closed__22 = _init_l_main___closed__22();
lean_mark_persistent(l_main___closed__22);
l_main___closed__23 = _init_l_main___closed__23();
lean_mark_persistent(l_main___closed__23);
l_main___closed__24 = _init_l_main___closed__24();
lean_mark_persistent(l_main___closed__24);
l_main___closed__25 = _init_l_main___closed__25();
lean_mark_persistent(l_main___closed__25);
l_main___closed__26 = _init_l_main___closed__26();
lean_mark_persistent(l_main___closed__26);
l_main___closed__27 = _init_l_main___closed__27();
lean_mark_persistent(l_main___closed__27);
return lean_io_result_mk_ok(lean_box(0));
}
void lean_initialize_runtime_module();

  #if defined(WIN32) || defined(_WIN32)
  #include <windows.h>
  #endif

  int main(int argc, char ** argv) {
  #if defined(WIN32) || defined(_WIN32)
  SetErrorMode(SEM_FAILCRITICALERRORS);
  #endif
  lean_object* in; lean_object* res;
lean_initialize_runtime_module();
lean_set_panic_messages(false);
res = initialize_Main(1 /* builtin */, lean_io_mk_world());
lean_set_panic_messages(true);
lean_io_mark_end_initialization();
if (lean_io_result_is_ok(res)) {
lean_dec_ref(res);
lean_init_task_manager();
res = _lean_main(lean_io_mk_world());
}
lean_finalize_task_manager();
if (lean_io_result_is_ok(res)) {
  int ret = 0;
  lean_dec_ref(res);
  return ret;
} else {
  lean_io_result_show_error(res);
  lean_dec_ref(res);
  return 1;
}
}
#ifdef __cplusplus
}
#endif
