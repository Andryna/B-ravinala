import { useEffect, useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Package, Receipt, Users, TrendingUp, Home, Plus, FileText, LogOut } from "lucide-react";

// Interface pour les stats
interface Stats {
  totalClients: number;
  totalTransactions: number;
  clientsEnAlerte: number;
}

// Layout interne avec footer
function Layout({ children, userRole }: { children: React.ReactNode; userRole?: "livreur" | "gerant" | null }) {
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      alert("Impossible de se déconnecter");
    } else {
      navigate("/auth");
    }
  };

  const navItems = [
    { path: "/", icon: Home, label: "Accueil", roles: ["livreur", "gerant"] },
    { path: "/clients", icon: Users, label: "Clients", roles: ["gerant"] },
    { path: "/transaction", icon: Plus, label: "Transaction", roles: ["livreur", "gerant"] },
    { path: "/livraisons", icon: FileText, label: "Livraisons", roles: ["livreur", "gerant"] },
    { path: "/rapports", icon: FileText, label: "Rapports", roles: ["gerant"] },
  ];

  const filteredNavItems = navItems.filter(
    (item) => !item.roles || (userRole && item.roles.includes(userRole))
  );

  return (
    <div className="flex flex-col min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 w-full border-b bg-card shadow-sm">
        <div className="container flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary">
              <span className="text-lg font-bold text-primary-foreground">B</span>
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground">Boulangerie Ravinala</h1>
              <p className="text-xs text-muted-foreground">Gestion des pains</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={handleLogout}>
            <LogOut className="h-5 w-5" />
          </Button>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 container px-4 py-6">{children}</main>

      {/* Footer / navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 border-t bg-card shadow-lg">
        <div className="container flex justify-around px-4 py-2">
          {filteredNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <Link key={item.path} to={item.path}>
                <Button
                  variant="ghost"
                  className={`flex flex-col items-center gap-1 h-auto py-2 px-4 ${
                    isActive ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-xs">{item.label}</span>
                </Button>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

// Composant Index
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
    <Layout userRole="gerant">
      <div className="space-y-6 pb-28">
        {/* Titre */}
        <div>
          <h1 className="text-3xl font-bold">Tableau de Bord</h1>
          <p className="text-muted-foreground">
            {userRole === "gerant"
              ? "Fijerena ny ankapoben'ny tsena"
              : "Tonga soa"}
          </p>
        </div>

        {/* Statistiques */}
        {userRole === "gerant" && stats && (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Card className="shadow">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Ny Clients rehetra</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalClients}</div>
              </CardContent>
            </Card>

            <Card className="shadow">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Total Livraison</CardTitle>
                <Receipt className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalTransactions}</div>
              </CardContent>
            </Card>

            <Card className="shadow">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Clients tsy mpandoa vola</CardTitle>
                <TrendingUp className="h-4 w-4 text-alert" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-alert">{stats.clientsEnAlerte}</div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Accès rapide */}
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
                <p className="font-semibold">Handray Vola</p>
                <p className="text-sm text-muted-foreground">Hampiditra ny vola voaray avy amin'ny Client</p>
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
                    <p className="font-semibold">Ireo Clients</p>
                    <p className="text-sm text-muted-foreground">hijery ny vola mbola any amin'ny clients sy ny mombamomba azy</p>
                  </div>
                </button>

                <button
                  onClick={() => navigate("/rapports")}
                  className="flex w-full items-center gap-4 rounded-lg border p-4 hover:bg-accent transition-colors"
                >
                  <Receipt className="h-8 w-8 text-primary" />
                  <div className="text-left">
                    <p className="font-semibold">Atsipiriany</p>
                    <p className="text-sm text-muted-foreground">Hijery ny atsipirian'ny fivoaran'ny livraison sy ny  tsena</p>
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
