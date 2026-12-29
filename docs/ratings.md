# Player ratings

From the 2027 season onward, the group shares one counter. Every tenth confirmed game triggers a rating update. Only results from that cycle count. For a player with $J$ appearances, $W$ wins, $D$ draws and $L$ losses, the public win rate is $W/J$. The rating calculation gives half credit for a draw and weights the result by participation.

$$
p_i=\frac{W_i+0.5D_i}{J_i},\qquad
c_i=\left(\frac{J_i}{10}\right)^2
$$

$$
a_i=6(p_i-0.5)c_i=0.03J_i(W_i-L_i)
$$

Quadratic weighting makes a short winning streak count less than sustained participation. Three wins from three games earn **+0.27** before normalization. Ten wins from ten earn **+3.00**. An inactive player gets zero weight and zero adjustment. Winning margins have no effect.

## Keeping the rating pool stable

Each game has as many winners as losers, but those players may have played different numbers of games. Weighting by participation can therefore make the raw adjustments sum to a nonzero value. The [rating engine](../private/ratings.php) subtracts a share of the imbalance from each raw adjustment, proportional to participation weight.

$$
\lambda=\frac{\sum_j a_j}{\sum_j c_j},\quad
\Delta_i=a_i-c_i\lambda
$$

The next rating is $r_i'=r_i+\Delta_i$. If any rating would fall outside 0–100, the engine adjusts $\lambda$ by bisection so the bounded changes still sum to zero. With no participation, ratings stay unchanged. Rounding happens only for display.
