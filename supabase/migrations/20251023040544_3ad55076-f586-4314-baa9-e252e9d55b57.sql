-- Create enum for user roles
CREATE TYPE public.app_role AS ENUM ('livreur', 'gerant');

-- Create user_roles table
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  UNIQUE (user_id, role)
);

-- Enable RLS on user_roles
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Create security definer function to check roles
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- Create clients table
CREATE TABLE public.clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nom TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS on clients
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

-- Create enum for transaction type
CREATE TYPE public.transaction_type AS ENUM ('livraison', 'paiement');

-- Create transactions table
CREATE TABLE public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE NOT NULL,
  type transaction_type NOT NULL,
  brioches_livrees INTEGER NOT NULL DEFAULT 0,
  galettes_livrees INTEGER NOT NULL DEFAULT 0,
  montant_paye DECIMAL(10, 2) NOT NULL DEFAULT 0,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS on transactions
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

-- RLS Policies for clients
CREATE POLICY "Authenticated users can view all clients"
  ON public.clients FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Gerants can insert clients"
  ON public.clients FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'gerant'));

CREATE POLICY "Gerants can update clients"
  ON public.clients FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'gerant'));

CREATE POLICY "Gerants can delete clients"
  ON public.clients FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'gerant'));

-- RLS Policies for transactions
CREATE POLICY "Authenticated users can view all transactions"
  ON public.transactions FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can insert transactions"
  ON public.transactions FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Gerants can update transactions"
  ON public.transactions FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'gerant'));

CREATE POLICY "Gerants can delete transactions"
  ON public.transactions FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'gerant'));

-- RLS Policies for user_roles
CREATE POLICY "Users can view their own role"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Gerants can view all roles"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'gerant'));

CREATE POLICY "Gerants can manage roles"
  ON public.user_roles FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'gerant'));

-- Function to calculate client debt
CREATE OR REPLACE FUNCTION public.calculate_client_debt(client_uuid UUID)
RETURNS TABLE (
  total_brioches_livrees INTEGER,
  total_galettes_livrees INTEGER,
  total_paye DECIMAL,
  dette_brioches INTEGER,
  dette_galettes INTEGER,
  dette_monetaire DECIMAL,
  statut_dette TEXT
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  total_b INTEGER := 0;
  total_g INTEGER := 0;
  total_p DECIMAL := 0;
  dette_b INTEGER := 0;
  dette_g INTEGER := 0;
  dette_m DECIMAL := 0;
  montant_restant DECIMAL := 0;
  prix_brioche CONSTANT DECIMAL := 400;
  prix_galette CONSTANT DECIMAL := 250;
BEGIN
  -- Calculate totals
  SELECT 
    COALESCE(SUM(CASE WHEN type = 'livraison' THEN brioches_livrees ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN type = 'livraison' THEN galettes_livrees ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN type = 'paiement' THEN montant_paye ELSE 0 END), 0)
  INTO total_b, total_g, total_p
  FROM public.transactions
  WHERE client_id = client_uuid;
  
  -- Calculate debt
  montant_restant := total_p;
  
  -- First, pay off brioches
  IF total_b * prix_brioche <= montant_restant THEN
    dette_b := 0;
    montant_restant := montant_restant - (total_b * prix_brioche);
  ELSE
    dette_b := total_b - FLOOR(montant_restant / prix_brioche);
    montant_restant := 0;
  END IF;
  
  -- Then, pay off galettes
  IF montant_restant > 0 THEN
    IF total_g * prix_galette <= montant_restant THEN
      dette_g := 0;
    ELSE
      dette_g := total_g - FLOOR(montant_restant / prix_galette);
    END IF;
  ELSE
    dette_g := total_g;
  END IF;
  
  -- Calculate monetary debt
  dette_m := (dette_b * prix_brioche) + (dette_g * prix_galette);
  
  -- Return results
  RETURN QUERY SELECT 
    total_b,
    total_g,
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
$$;

-- Create trigger for updated_at on clients
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_clients_updated_at
  BEFORE UPDATE ON public.clients
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();