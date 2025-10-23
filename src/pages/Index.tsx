import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import Layout from "@/components/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Package, Receipt, Users, TrendingUp } from "lucide-react";

interface Stats {
  totalClients: number;
  totalTransactions: number;
  clientsEnAlerte: number;
}

export default function Index() {
  const [userRole, setUserRole] = useState<"livreur" | "gerant" | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    
    if (!session) {
      navigate("/auth");
      return;
    }

    const { data } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", session.user.id)
      .single();

    if (data) {
      setUserRole(data.role as "livreur" | "gerant");
      if (data.role === "gerant") {
        fetchStats();
      }
    }
  };

  const fetchStats = async () => {
    const { data: clientsData } = await supabase
      .from("clients")
      .select("id");

    const { data: transactionsData } = await supabase
      .from("transactions")
      .select("id");

    let alertCount = 0;
    if (clientsData) {
      for (const client of clientsData) {
        const { data } = await supabase.rpc("calculate_client_debt", {
          client_uuid: client.id,
        });
        if (data && data[0]?.statut_dette === "ALERTE MAX") {
          alertCount++;
        }
      }
    }

    setStats({
      totalClients: clientsData?.length || 0,
      totalTransactions: transactionsData?.length || 0,
      clientsEnAlerte: alertCount,
    });
  };

  return (
    <Layout userRole={userRole}>
      <div className="space-y-6 pb-20">
        <div>
          <h1 className="text-3xl font-bold">Tableau de Bord</h1>
          <p className="text-muted-foreground">
            {userRole === "gerant" ? "Vue d'ensemble de votre boulangerie" : "Bienvenue"}
          </p>
        </div>

        {userRole === "gerant" && stats && (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Card className="shadow">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Clients</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalClients}</div>
              </CardContent>
            </Card>

            <Card className="shadow">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Transactions</CardTitle>
                <Receipt className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalTransactions}</div>
              </CardContent>
            </Card>

            <Card className="shadow">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Clients en Alerte</CardTitle>
                <TrendingUp className="h-4 w-4 text-alert" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-alert">{stats.clientsEnAlerte}</div>
              </CardContent>
            </Card>
          </div>
        )}

        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle>Accès rapide</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <button
              onClick={() => navigate("/transaction")}
              className="flex w-full items-center gap-4 rounded-lg border p-4 hover:bg-accent transition-colors"
            >
              <Package className="h-8 w-8 text-primary" />
              <div className="text-left">
                <p className="font-semibold">Nouvelle Transaction</p>
                <p className="text-sm text-muted-foreground">Enregistrer une livraison ou un paiement</p>
              </div>
            </button>

            {userRole === "gerant" && (
              <>
                <button
                  onClick={() => navigate("/clients")}
                  className="flex w-full items-center gap-4 rounded-lg border p-4 hover:bg-accent transition-colors"
                >
                  <Users className="h-8 w-8 text-primary" />
                  <div className="text-left">
                    <p className="font-semibold">Fiche Clients</p>
                    <p className="text-sm text-muted-foreground">Consulter les dettes de vos clients</p>
                  </div>
                </button>

                <button
                  onClick={() => navigate("/rapports")}
                  className="flex w-full items-center gap-4 rounded-lg border p-4 hover:bg-accent transition-colors"
                >
                  <Receipt className="h-8 w-8 text-primary" />
                  <div className="text-left">
                    <p className="font-semibold">Rapports</p>
                    <p className="text-sm text-muted-foreground">Consulter l'historique des transactions</p>
                  </div>
                </button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
