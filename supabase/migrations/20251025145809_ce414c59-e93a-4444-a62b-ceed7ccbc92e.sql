-- Fix search_path for calculate_client_debt function
DROP FUNCTION IF EXISTS public.calculate_client_debt(uuid);

CREATE OR REPLACE FUNCTION public.calculate_client_debt(client_uuid uuid)
RETURNS TABLE(
  total_brioches_livrees integer,
  total_galettes_livrees integer,
  total_brioches_remplacees integer,
  total_galettes_remplacees integer,
  total_paye numeric,
  dette_brioches integer,
  dette_galettes integer,
  dette_monetaire numeric,
  statut_dette text
)
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $function$
DECLARE
  total_b INTEGER := 0;
  total_g INTEGER := 0;
  total_b_rempl INTEGER := 0;
  total_g_rempl INTEGER := 0;
  total_p DECIMAL := 0;
  dette_b INTEGER := 0;
  dette_g INTEGER := 0;
  dette_m DECIMAL := 0;
  montant_restant DECIMAL := 0;
  prix_brioche CONSTANT DECIMAL := 400;
  prix_galette CONSTANT DECIMAL := 250;
  total_b_facturable INTEGER := 0;
  total_g_facturable INTEGER := 0;
BEGIN
  -- Calculate totals including replacements
  SELECT 
    COALESCE(SUM(CASE WHEN type = 'livraison' THEN brioches_livrees ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN type = 'livraison' THEN galettes_livrees ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN type = 'livraison' THEN brioches_remplacees ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN type = 'livraison' THEN galettes_remplacees ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN type = 'paiement' THEN montant_paye ELSE 0 END), 0)
  INTO total_b, total_g, total_b_rempl, total_g_rempl, total_p
  FROM public.transactions
  WHERE client_id = client_uuid;
  
  -- Calculate billable items (new deliveries only, replacements are free)
  total_b_facturable := total_b;
  total_g_facturable := total_g;
  
  -- Calculate debt
  montant_restant := total_p;
  
  -- First, pay off brioches
  IF total_b_facturable * prix_brioche <= montant_restant THEN
    dette_b := 0;
    montant_restant := montant_restant - (total_b_facturable * prix_brioche);
  ELSE
    dette_b := total_b_facturable - FLOOR(montant_restant / prix_brioche);
    montant_restant := 0;
  END IF;
  
  -- Then, pay off galettes
  IF montant_restant > 0 THEN
    IF total_g_facturable * prix_galette <= montant_restant THEN
      dette_g := 0;
    ELSE
      dette_g := total_g_facturable - FLOOR(montant_restant / prix_galette);
    END IF;
  ELSE
    dette_g := total_g_facturable;
  END IF;
  
  -- Calculate monetary debt
  dette_m := (dette_b * prix_brioche) + (dette_g * prix_galette);
  
  -- Return results
  RETURN QUERY SELECT 
    total_b,
    total_g,
    total_b_rempl,
    total_g_rempl,
    total_p,
    dette_b,
    dette_g,
    dette_m,
    CASE
      WHEN dette_m >= 40000 THEN 'ALERTE MAX'
      WHEN dette_m > 0 THEN 'DUE'
      ELSE 'OK'
    END;
END;
$function$;

-- Fix search_path for update_updated_at_column function
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$function$;