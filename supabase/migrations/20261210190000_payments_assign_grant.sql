-- «Asignar» un cobro a un concepto (control económico) cambia estas tres columnas, que
-- 20261013110000 no concedía: la acción fallaba con «permission denied».
-- La policy payments_update_portal_annotated sigue limitando a admin/manager del Portal y a
-- cobros anotados por el Portal (method no nulo).

grant update (fee_code, billing_month, concept) on public.payments to authenticated;

notify pgrst, 'reload schema';
