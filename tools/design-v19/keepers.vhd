-- SPICE: the six sealed boards of level vhdl-3 (docs/DESIGN-v19-vhdl.md, 5.3), for tools/design-v19/ghdl.js. The game plays them in src/stages/vhdl-engine.js.
library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;

entity KEEPER is
  port (
    CLK, RST, LINK : in std_logic;
    CODE : in  std_logic_vector(7 downto 0);
    CNT  : out integer range 0 to 15 := 0;
    DOOR : out std_logic := '0'
  );
end KEEPER;
--@ 1 good: stays at 15
architecture N1 of KEEPER is
  signal C : integer range 0 to 15 := 0;
begin
  CNT <= C;
  process (CLK) begin
    if rising_edge(CLK) then
      if RST = '1' then C <= 0; DOOR <= '0';
      else
        if LINK = '1' then C <= 0; elsif C < 15 then C <= C + 1; end if;
        if CODE = x"A5" then DOOR <= '1'; else DOOR <= '0'; end if;
      end if;
    end if;
  end process;
end N1;
--@ 2 good: stays at 12, where the specification stops
architecture N2 of KEEPER is
  signal C : integer range 0 to 15 := 0;
begin
  CNT <= C;
  process (CLK) begin
    if rising_edge(CLK) then
      if RST = '1' then C <= 0; DOOR <= '0';
      else
        if LINK = '1' then C <= 0; elsif C < 12 then C <= C + 1; end if;
        if CODE = x"A5" then DOOR <= '1'; else DOOR <= '0'; end if;
      end if;
    end if;
  end process;
end N2;
--@ 3 bad: the carry into the fourth bit needs 8 ns
architecture N3 of KEEPER is
  signal C : unsigned(3 downto 0) := "0000";
  signal CARRY : std_logic := '0';
begin
  CNT <= to_integer(C);
  CARRY <= '1' after 8 ns when C(2 downto 0) = "111" else '0';
  process (CLK) begin
    if rising_edge(CLK) then
      if RST = '1' then C <= "0000"; DOOR <= '0';
      else
        if LINK = '1' then C <= "0000";
        elsif C /= "1111" then
          C(2 downto 0) <= C(2 downto 0) + 1;
          C(3) <= C(3) xor CARRY;
        end if;
        if CODE = x"A5" then DOOR <= '1'; else DOOR <= '0'; end if;
      end if;
    end if;
  end process;
end N3;
--@ 4 good: goes on from 15 to 0
architecture N4 of KEEPER is
  signal C : unsigned(3 downto 0) := "0000";
begin
  CNT <= to_integer(C);
  process (CLK) begin
    if rising_edge(CLK) then
      if RST = '1' then C <= "0000"; DOOR <= '0';
      else
        if LINK = '1' then C <= "0000"; else C <= C + 1; end if;
        if CODE = x"A5" then DOOR <= '1'; else DOOR <= '0'; end if;
      end if;
    end if;
  end process;
end N4;
--@ 5 bad: a power cut right after 5A, and the lock never opens again
architecture N5 of KEEPER is
  signal C : integer range 0 to 15 := 0;
  signal HALF, STUCK : std_logic := '0';
begin
  CNT <= C;
  process (CLK) begin
    if rising_edge(CLK) then
      if RST = '1' then
        C <= 0; DOOR <= '0'; HALF <= '0';
        if HALF = '1' then STUCK <= '1'; end if;
      else
        if LINK = '1' then C <= 0; elsif C < 15 then C <= C + 1; end if;
        if CODE = x"A5" and STUCK = '0' then DOOR <= '1'; else DOOR <= '0'; end if;
        if CODE = x"5A" then HALF <= '1'; else HALF <= '0'; end if;
      end if;
    end if;
  end process;
end N5;
--@ 6 good: stays at 13; the door stays as it is until the next code
architecture N6 of KEEPER is
  signal C : integer range 0 to 15 := 0;
begin
  CNT <= C;
  process (CLK) begin
    if rising_edge(CLK) then
      if RST = '1' then C <= 0; DOOR <= '0';
      else
        if LINK = '1' then C <= 0; elsif C < 13 then C <= C + 1; end if;
        if CODE = x"A5" then DOOR <= '1'; elsif CODE /= x"00" then DOOR <= '0'; end if;
      end if;
    end if;
  end process;
end N6;
